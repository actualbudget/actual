import { isIP } from 'node:net';

import type { Request, Response } from 'express';
import proxyaddr from 'proxy-addr';

import { getSession } from '#account-db';
import { config } from '#load-config';

export const TOKEN_EXPIRATION_NEVER = -1;
const MS_PER_SECOND = 1000;

export function validateSession(req: Request, res: Response) {
  let { token } = req.body || {};

  if (!token) {
    token = req.headers['x-actual-token'];
  }

  const session = getSession(token);

  if (!session) {
    res.status(401);
    res.send({
      status: 'error',
      reason: 'unauthorized',
      details: 'token-not-found',
    });
    return null;
  }

  if (
    session.expires_at !== TOKEN_EXPIRATION_NEVER &&
    session.expires_at * MS_PER_SECOND <= Date.now()
  ) {
    res.status(401);
    res.send({
      status: 'error',
      reason: 'token-expired',
    });
    return null;
  }

  return session;
}

export function validateAuthHeader(req: Request) {
  // fallback to trustedProxies when trustedAuthProxies not set
  const configuredTrustedAuthProxies: string[] =
    config.get('trustedAuthProxies');

  const trustedAuthProxies: string[] =
    configuredTrustedAuthProxies.length > 0
      ? configuredTrustedAuthProxies
      : config.get('trustedProxies');
  // ensure the first hop from our server is trusted
  const peer = req.socket.remoteAddress;
  if (peer === undefined) {
    console.error(`Header Auth Login attempted but there was no defined peer.`);
    return false;
  }
  const normalizedTrustedAuthProxies = trustedAuthProxies.flatMap(proxy => {
    if (proxy.endsWith('/0')) {
      const address = proxy.slice(0, -2);
      const family = isIP(address);

      if (family === 6) {
        return ['::/1', '8000::/1'];
      }

      if (family === 4) {
        return ['0.0.0.0/1', '128.0.0.0/1'];
      }
    }

    return [proxy];
  });

  const isTrusted = proxyaddr.compile(normalizedTrustedAuthProxies);
  const matched = isTrusted(peer, 0);

  if (matched) {
    console.info(`Header Auth Login permitted from ${peer}`);
    return true;
  } else {
    console.warn(`Header Auth Login attempted from ${peer}`);
    return false;
  }
}
