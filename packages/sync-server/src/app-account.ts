import express from 'express';
import rateLimit from 'express-rate-limit';

import {
  bootstrap,
  getAccountDb,
  getActiveLoginMethod,
  getLoginMethod,
  getServerPrefs,
  getUserInfo,
  isAdmin,
  isOpenIdEnforced,
  listLoginMethods,
  needsBootstrap,
  setServerPrefs,
} from './account-db';
import {
  firstOpenIdLoginNeedsPassword,
  loginWithOpenIdSetup,
} from './accounts/openid';
import {
  changePassword,
  isValidPassword,
  loginWithPassword,
  passwordNeedsRehash,
} from './accounts/password';
import { config } from './load-config';
import { errorMiddleware, requestLoggerMiddleware } from './util/middlewares';
import { validateBudgetSession } from './util/validate-budget-session';
import { validateAuthHeader, validateSession } from './util/validate-user';

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(errorMiddleware);
app.use(requestLoggerMiddleware);

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per window
  legacyHeaders: false,
  standardHeaders: true,
  skipSuccessfulRequests: true,
  message: { status: 'error', reason: 'too-many-requests' },
});

export { app as handlers, authRateLimiter };

// Non-authenticated endpoints:
//
// /needs-bootstrap
// /boostrap (special endpoint for setting up the instance, cant call again)
// /login

app.get('/needs-bootstrap', (req, res) => {
  const availableLoginMethods = listLoginMethods();
  res.send({
    status: 'ok',
    data: {
      bootstrapped: !needsBootstrap(),
      loginMethod:
        availableLoginMethods.length === 1
          ? availableLoginMethods[0].method
          : getLoginMethod(),
      availableLoginMethods,
      firstOpenIdLoginNeedsPassword: firstOpenIdLoginNeedsPassword(),
      multiuser: getActiveLoginMethod() === 'openid',
    },
  });
});

app.post('/bootstrap', authRateLimiter, async (req, res) => {
  // ACTUAL_OPENID_ENFORCE: if the configured OpenID could not be set up at
  // startup, do not let a password become the first login method instead.
  if (
    req.body &&
    'password' in req.body &&
    config.get('enforceOpenId') &&
    (config.get('openId.discoveryURL') ||
      config.get('openId.issuer.authorization_endpoint')) &&
    needsBootstrap()
  ) {
    res.status(400).send({ status: 'error', reason: 'openid-enforced' });
    return;
  }

  const boot = await bootstrap(req.body);

  if (boot?.error) {
    res.status(400).send({ status: 'error', reason: boot?.error });
    return;
  }
  res.send({ status: 'ok', data: boot });
});

app.get('/login-methods', (req, res) => {
  const methods = listLoginMethods();
  res.send({ status: 'ok', methods });
});

app.post('/login', authRateLimiter, async (req, res) => {
  const loginMethod = getLoginMethod(req);

  // ACTUAL_OPENID_ENFORCE: once OpenID is active, refuse every login that
  // checks the server password, which the header method does as well.
  if (
    (req.body?.loginMethod === 'password' || loginMethod !== 'openid') &&
    isOpenIdEnforced()
  ) {
    res.status(400).send({ status: 'error', reason: 'openid-enforced' });
    return;
  }

  console.log('Logging in via ' + loginMethod);
  let tokenRes: Awaited<ReturnType<typeof loginWithPassword>>;
  switch (loginMethod) {
    case 'header': {
      const headerVal = req.get('x-actual-password') || '';
      const obfuscated =
        '*'.repeat(headerVal.length) || 'No password provided.';
      console.debug('HEADER VALUE: ' + obfuscated);
      if (headerVal === '') {
        res.send({ status: 'error', reason: 'invalid-header' });
        return;
      } else {
        if (validateAuthHeader(req)) {
          tokenRes = await loginWithPassword(headerVal);
        } else {
          res.send({ status: 'error', reason: 'proxy-not-trusted' });
          return;
        }
      }
      break;
    }
    case 'openid': {
      const { error, url } = await loginWithOpenIdSetup(
        req.body.returnUrl,
        req.body.password,
      );
      if (error) {
        res.status(400).send({ status: 'error', reason: error });
        return;
      }
      res.send({ status: 'ok', data: { returnUrl: url } });
      return;
    }

    default:
      tokenRes = await loginWithPassword(req.body.password);
      break;
  }
  const { error, token } = tokenRes;

  if (error) {
    res.status(400).send({ status: 'error', reason: error });
    return;
  }

  res.send({ status: 'ok', data: { token } });
});

app.post('/logout', (req, res) => {
  const token = req.body?.token;
  if (typeof token !== 'string' || !token) {
    res.status(400).send({ status: 'error', reason: 'invalid-token' });
    return;
  }
  getAccountDb().mutate('DELETE FROM sessions WHERE token = ?', [token]);
  res.send({ status: 'ok', data: {} });
});

app.post('/change-password', authRateLimiter, async (req, res) => {
  const session = validateSession(req, res);
  if (!session) return;

  if (!isAdmin(session.user_id)) {
    res.status(403).send({
      status: 'error',
      reason: 'forbidden',
      details: 'permission-not-found',
    });
    return;
  }

  if (session.auth_method !== 'password') {
    res.status(403).send({
      status: 'error',
      reason: 'forbidden',
      details: 'password-auth-not-active',
    });
    return;
  }

  if (!isValidPassword(req.body.currentPassword)) {
    res
      .status(400)
      .send({ status: 'error', reason: 'invalid-current-password' });
    return;
  }

  const { error } = await changePassword(
    req.body.password,
    req.body.currentPassword,
  );

  if (error) {
    res.status(400).send({ status: 'error', reason: error });
    return;
  }

  res.send({ status: 'ok', data: {} });
});

app.post('/server-prefs', (req, res) => {
  const session = validateSession(req, res);
  if (!session) return;

  if (!isAdmin(session.user_id)) {
    res.status(403).send({
      status: 'error',
      reason: 'forbidden',
      details: 'permission-not-found',
    });
    return;
  }

  const { prefs } = req.body || {};

  if (!prefs || typeof prefs !== 'object') {
    res.status(400).send({ status: 'error', reason: 'invalid-prefs' });
    return;
  }

  setServerPrefs(prefs);

  res.send({ status: 'ok', data: {} });
});

app.get('/validate', (req, res) => {
  const session = validateBudgetSession(req, res);
  if (session && 'apiKeyFileIds' in session) {
    res.send({
      status: 'ok',
      data: { validated: true, loginMethod: 'api-key' },
    });
    return;
  }
  if (session) {
    const user = getUserInfo(session.user_id);
    if (!user) {
      res.status(400).send({ status: 'error', reason: 'User not found' });
      return;
    }

    res.send({
      status: 'ok',
      data: {
        validated: true,
        userName: user?.user_name,
        permission: user?.role,
        userId: session?.user_id,
        displayName: user?.display_name,
        loginMethod: session?.auth_method,
        // Logging in with the password again is what upgrades it, so this
        // only concerns sessions that were opened with it
        passwordNeedsUpgrade:
          session.auth_method === 'password' && passwordNeedsRehash(),
        prefs: getServerPrefs(),
      },
    });
  }
});
