// @ts-strict-ignore
import createDebug from 'debug';
import { custom, generators, Issuer } from 'openid-client';
import { v4 as uuidv4 } from 'uuid';

import { clearExpiredSessions, getAccountDb } from '#account-db';
import { config } from '#load-config';
import {
  getUserByUsername,
  transferAllFilesFromUser,
} from '#services/user-service';
import { TOKEN_EXPIRATION_NEVER } from '#util/validate-user';

import { checkPassword } from './password';

export type ConfigParameter = {
  issuer?: string;
  discoveryURL?: string;
  client_id?: string;
  client_secret?: string;
  server_hostname?: string;
};

const debugSensitive = createDebug('actual-sensitive:openid');

// Set here and not when OpenID is enabled, so that it also holds after a
// restart: the library's own default is too short for a slow provider.
custom.setHttpOptionsDefaults({
  timeout: 20 * 1000, // 20 seconds
});

export async function bootstrapOpenId(configParameter: ConfigParameter) {
  if (!('issuer' in configParameter) && !('discoveryURL' in configParameter)) {
    return { error: 'missing-issuer-or-discoveryURL' };
  }
  if (!('client_id' in configParameter)) {
    return { error: 'missing-client-id' };
  }
  if (!('client_secret' in configParameter)) {
    return { error: 'missing-client-secret' };
  }
  if (!('server_hostname' in configParameter)) {
    return { error: 'missing-server-hostname' };
  }

  try {
    //FOR BACKWARD COMPATIBLITY:
    //If we don't put discoverURL into the issuer, it will break already enabled openid instances
    if (configParameter.discoveryURL) {
      configParameter.issuer = configParameter.discoveryURL;
      delete configParameter.discoveryURL;
    }

    await setupOpenIdClient(configParameter);
  } catch (error) {
    console.error('Error setting up OpenID client');
    debugSensitive('Error setting up OpenID client: %O', error);
    return { error: 'configuration-error' };
  }

  const accountDb = getAccountDb();
  try {
    accountDb.transaction(() => {
      accountDb.mutate('DELETE FROM auth WHERE method = ?', ['openid']);
      accountDb.mutate('UPDATE auth SET active = 0');
      accountDb.mutate(
        "INSERT INTO auth (method, display_name, extra_data, active) VALUES ('openid', 'OpenID', ?, 1)",
        [JSON.stringify(configParameter)],
      );
    });
  } catch (error) {
    console.error('Error updating auth table');
    debugSensitive('Error updating auth table: %O', error);
    return { error: 'database-error' };
  }

  return {};
}

const PROVIDER_UNREACHABLE = 'openid-provider-unreachable';
const IDENTITY_MISMATCH = 'openid-identity-mismatch';

async function setupOpenIdClient(configParameter) {
  const issuer =
    typeof configParameter.issuer === 'string'
      ? await Issuer.discover(configParameter.issuer).catch(error => {
          debugSensitive('OpenID discovery failed: %O', error);
          throw new Error(PROVIDER_UNREACHABLE);
        })
      : new Issuer({
          issuer: configParameter.issuer.name,
          authorization_endpoint: configParameter.issuer.authorization_endpoint,
          token_endpoint: configParameter.issuer.token_endpoint,
          userinfo_endpoint: configParameter.issuer.userinfo_endpoint,
        });

  const client = new issuer.Client({
    client_id: configParameter.client_id,
    client_secret: configParameter.client_secret,
    redirect_uri: new URL(
      '/openid/callback',
      resolveServerHostname(configParameter.server_hostname),
    ).toString(),
    validate_id_token: true,
  });

  return client;
}

// The first OpenID login creates the server owner, so on a server that has a
// password it must supply it. This reads the auth table directly because
// listLoginMethods() hides the password method when OpenID is enforced.
export function firstOpenIdLoginNeedsPassword(): boolean {
  const accountDb = getAccountDb();
  const { namedUsers } = accountDb.first(
    "SELECT count(*) AS namedUsers FROM users WHERE user_name <> ''",
  );
  return (
    namedUsers === 0 &&
    accountDb.first("SELECT 1 FROM auth WHERE method = 'password'") != null
  );
}

// Reads the stored OpenID settings (a row of the `auth` table) and connects to
// the provider with them. Unusable settings and an unreachable provider get
// separate errors: only the latter is fixed at the provider.
async function connectToProvider(auth) {
  if (!auth) {
    return { error: 'openid-not-configured' };
  }

  let settings;
  try {
    settings = JSON.parse(auth.extra_data);
  } catch (error) {
    console.error('Error parsing OpenID configuration');
    debugSensitive('Error parsing OpenID configuration: %O', error);
    return { error: 'openid-setup-failed' };
  }

  try {
    return { settings, client: await setupOpenIdClient(settings) };
  } catch (error) {
    console.error('Error setting up OpenID client');
    debugSensitive('Error setting up OpenID client: %O', error);
    return {
      error:
        error.message === PROVIDER_UNREACHABLE
          ? PROVIDER_UNREACHABLE
          : 'openid-setup-failed',
    };
  }
}

export async function loginWithOpenIdSetup(
  returnUrl,
  firstTimeLoginPassword = '',
) {
  if (!returnUrl) {
    return { error: 'return-url-missing' };
  }
  if (!isValidRedirectUrl(returnUrl)) {
    return { error: 'invalid-return-url' };
  }

  const accountDb = getAccountDb();

  if (
    firstOpenIdLoginNeedsPassword() &&
    !(await checkPassword(firstTimeLoginPassword))
  ) {
    return { error: 'invalid-password' };
  }

  const { error, client } = await connectToProvider(
    accountDb.first('SELECT extra_data FROM auth WHERE method = ?', ['openid']),
  );
  if (error) {
    return { error };
  }

  const state = generators.state();
  const code_verifier = generators.codeVerifier();
  const code_challenge = generators.codeChallenge(code_verifier);

  const now_time = Date.now();
  const expiry_time = now_time + 300 * 1000;

  accountDb.mutate(
    'DELETE FROM pending_openid_requests WHERE expiry_time < ?',
    [now_time],
  );
  accountDb.mutate(
    'INSERT INTO pending_openid_requests (state, code_verifier, return_url, expiry_time) VALUES (?, ?, ?, ?)',
    [state, code_verifier, returnUrl, expiry_time],
  );

  const url = client.authorizationUrl({
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge,
    code_challenge_method: 'S256',
  });

  return { url };
}

// A browser can request the same callback twice: on Android, a sign-in that
// started in the mobile app is handed to an installed copy of the web app,
// which requests it again a moment after the browser did. The provider's code
// works only once, so a repeat within ten seconds gets the first answer.
const recentCallbacks = new Map<
  string,
  ReturnType<typeof finalizeOpenIdLogin>
>();

export function loginWithOpenIdFinalize(body) {
  if (typeof body.code !== 'string' || typeof body.state !== 'string') {
    return finalizeOpenIdLogin(body);
  }
  const key = `${body.state} ${body.code}`;
  let result = recentCallbacks.get(key);
  if (!result) {
    result = finalizeOpenIdLogin(body);
    recentCallbacks.set(key, result);
    // Not a later attempt's entry, made after this one failed.
    const forget = () =>
      recentCallbacks.get(key) === result && recentCallbacks.delete(key);
    setTimeout(forget, 10 * 1000).unref();
    // Only a sign-in that worked needs repeating.
    result.then(({ error }) => error && forget(), forget);
  }
  return result;
}

// The provider's permanent id for a person. Plain OAuth2 providers such as
// GitHub have no `sub` but do have an `id`.
function getSubject(userInfo): string | null {
  const subject = userInfo.sub ?? userInfo.id;
  return subject == null || subject === '' ? null : String(subject);
}

// A subject only identifies a person within one provider and client. Manually
// configured issuers only have a display name, so use the endpoint that the
// subject comes from for those.
function getProviderId(settings, client): string {
  const issuer =
    typeof settings.issuer === 'string'
      ? client.issuer.metadata.issuer
      : settings.issuer.userinfo_endpoint;
  return JSON.stringify([issuer, settings.client_id]);
}

// Usernames and emails can pass to someone else at the provider, so they only
// find users that are not yet linked to an account at the current provider.
function findUser(
  identity: unknown,
  providerId: string,
  subject: string | null,
) {
  const accountDb = getAccountDb();
  const linkedUser =
    subject &&
    accountDb.first(
      'SELECT * FROM users WHERE openid_provider = ? AND openid_subject = ?',
      [providerId, subject],
    );
  if (linkedUser) {
    return linkedUser;
  }

  const user = accountDb.first(
    'SELECT * FROM users WHERE user_name = ? ORDER BY enabled DESC',
    [identity],
  );
  if (user?.openid_subject && user.openid_provider === providerId) {
    throw new Error(IDENTITY_MISMATCH);
  }
  return user;
}

async function finalizeOpenIdLogin(body) {
  if (!body.code) {
    return { error: 'missing-authorization-code' };
  }
  if (!body.state) {
    return { error: 'missing-state' };
  }

  const accountDb = getAccountDb();
  const getActiveAuth = () =>
    accountDb.first(
      "SELECT extra_data FROM auth WHERE method = 'openid' AND active = 1",
    );
  const auth = getActiveAuth();
  const { error, client, settings } = await connectToProvider(auth);
  if (error) {
    return { error };
  }

  const pendingRequest = accountDb.first(
    'SELECT code_verifier, return_url FROM pending_openid_requests WHERE state = ? AND expiry_time > ?',
    [body.state, Date.now()],
  );

  if (!pendingRequest) {
    return { error: 'invalid-or-expired-state' };
  }

  // A login state is good for one attempt only.
  accountDb.mutate('DELETE FROM pending_openid_requests WHERE state = ?', [
    body.state,
  ]);

  const { code_verifier, return_url } = pendingRequest;

  try {
    let tokenSet = null;

    if (!settings.authMethod || settings.authMethod === 'openid') {
      const params = { code: body.code, state: body.state, iss: body.iss };
      tokenSet = await client.callback(client.redirect_uris[0], params, {
        code_verifier,
        state: body.state,
      });
    } else {
      tokenSet = await client.grant({
        grant_type: 'authorization_code',
        code: body.code,
        redirect_uri: client.redirect_uris[0],
        code_verifier,
      });
    }
    const userInfo = await client.userinfo(tokenSet.access_token);
    const identity =
      userInfo.preferred_username ??
      userInfo.login ??
      userInfo.email ??
      userInfo.id ??
      userInfo.sub;

    // The admin that password logins use has an empty username.
    if (identity == null || identity === '') {
      return { error: 'openid-grant-failed: no identification was found' };
    }

    // The settings may have changed while waiting for the provider.
    if (getActiveAuth()?.extra_data !== auth.extra_data) {
      return { error: 'invalid-or-expired-state' };
    }

    const providerId = getProviderId(settings, client);
    const subject = getSubject(userInfo);

    let userId = null;
    try {
      accountDb.transaction(() => {
        const { countUsersWithUserName } = accountDb.first(
          'SELECT count(*) as countUsersWithUserName FROM users WHERE user_name <> ?',
          [''],
        );

        // Check if user was created by another transaction
        const existingUser = findUser(identity, providerId, subject);

        if (
          !existingUser &&
          (countUsersWithUserName === 0 ||
            config.get('userCreationMode') === 'login')
        ) {
          userId = uuidv4();
          accountDb.mutate(
            'INSERT INTO users (id, user_name, display_name, enabled, owner, role, openid_provider, openid_subject) VALUES (?, ?, ?, 1, ?, ?, ?, ?)',
            [
              userId,
              identity,
              userInfo.name ?? userInfo.email ?? identity,
              countUsersWithUserName === 0 ? '1' : '0',
              countUsersWithUserName === 0 ? 'ADMIN' : 'BASIC',
              providerId,
              subject,
            ],
          );

          if (countUsersWithUserName === 0) {
            const userFromPasswordMethod = getUserByUsername('');
            if (userFromPasswordMethod) {
              transferAllFilesFromUser(userId, userFromPasswordMethod.user_id);
            }
          }
        } else {
          if (!existingUser?.enabled) {
            throw new Error('openid-grant-failed');
          }

          if (subject) {
            accountDb.mutate(
              'UPDATE users SET openid_provider = ?, openid_subject = ? WHERE id = ?',
              [providerId, subject, existingUser.id],
            );
          }

          if (!existingUser.display_name && userInfo.name) {
            accountDb.mutate('UPDATE users set display_name = ? WHERE id = ?', [
              userInfo.name,
              existingUser.id,
            ]);
          }

          userId = existingUser.id;
        }
      });
    } catch (error) {
      if (error.message === 'user-already-exists') {
        return { error: 'user-already-exists' };
      } else if (error.message === 'openid-grant-failed') {
        return { error: 'openid-grant-failed' };
      } else if (error.message === IDENTITY_MISMATCH) {
        console.error(
          'OpenID login refused: the username belongs to a user who is linked to a different account at the provider',
        );
        return { error: IDENTITY_MISMATCH };
      } else {
        throw error; // Re-throw other unexpected errors
      }
    }

    const token = uuidv4();

    let expiration;
    if (config.get('token_expiration') === 'openid-provider') {
      expiration = tokenSet.expires_at ?? TOKEN_EXPIRATION_NEVER;
    } else if (config.get('token_expiration') === 'never') {
      expiration = TOKEN_EXPIRATION_NEVER;
    } else if (typeof config.get('token_expiration') === 'number') {
      expiration =
        Math.floor(Date.now() / 1000) + config.get('token_expiration');
    } else {
      expiration = Math.floor(Date.now() / 1000) + 10 * 60; // Default to 10 minutes
    }

    accountDb.mutate(
      'INSERT INTO sessions (token, expires_at, user_id, auth_method) VALUES (?, ?, ?, ?)',
      [token, expiration, userId, 'openid'],
    );

    clearExpiredSessions();

    return { url: `${return_url}/openid-cb?token=${token}` };
  } catch (error) {
    console.error('OpenID grant failed');
    debugSensitive('OpenID grant failed: %O', error);
    return { error: 'openid-grant-failed' };
  }
}

export function getServerHostname() {
  const auth = getAccountDb().first(
    'select * from auth WHERE method = ? and active = 1',
    ['openid'],
  );
  if (auth && auth.extra_data) {
    try {
      const openIdConfig = JSON.parse(auth.extra_data);
      return resolveServerHostname(openIdConfig.server_hostname);
    } catch (error) {
      console.error('Error parsing OpenID configuration');
      debugSensitive('Error parsing OpenID configuration: %O', error);
    }
  }
  return null;
}

let hasWarnedAboutServerHostname = false;

// ACTUAL_OPENID_SERVER_HOSTNAME (or openId.server_hostname in config.json)
// wins over the URL saved when OpenID was set up, so the public URL can still
// be changed after setting OpenID up from the UI.
function resolveServerHostname(savedHostname: string | undefined) {
  const configuredHostname = config.get('openId.server_hostname');
  if (!configuredHostname) {
    return savedHostname;
  }
  if (isHttpUrl(configuredHostname)) {
    return configuredHostname;
  }
  if (!hasWarnedAboutServerHostname) {
    hasWarnedAboutServerHostname = true;
    console.warn(
      'Ignoring the OpenID server hostname setting (ACTUAL_OPENID_SERVER_HOSTNAME): it must be a full URL such as https://actual.example.com',
    );
  }
  return savedHostname;
}

function isHttpUrl(value: string) {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidRedirectUrl(url: string | undefined): url is string {
  const serverHostname = getServerHostname();

  if (!serverHostname) {
    return false;
  }

  try {
    const redirectUrl = new URL(url);
    const serverUrl = new URL(serverHostname);

    // Same host and port as the server, and never a downgrade from its scheme:
    // the session token travels in this URL.
    const isServer =
      redirectUrl.host === serverUrl.host &&
      (redirectUrl.protocol === serverUrl.protocol ||
        redirectUrl.protocol === 'https:');

    // The desktop app listens on a local port and the mobile apps register
    // their own URL scheme; both use `localhost` as the host.
    const isLocalApp =
      redirectUrl.hostname === 'localhost' &&
      ['http:', 'actualbudget:'].includes(redirectUrl.protocol);

    return isServer || isLocalApp;
  } catch {
    return false;
  }
}
