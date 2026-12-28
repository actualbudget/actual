import { isIP } from 'node:net';

import type { Request, Response } from 'express';
import ipaddr from 'ipaddr.js';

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

type IpAddress = ReturnType<typeof ipaddr.parse>;

type TrustedSubnet = {
  address: IpAddress;
  prefix: number;
};

const TRUSTED_PROXY_RANGES: Record<string, string[]> = {
  loopback: ['127.0.0.0/8', '::1/128'],
  linklocal: ['169.254.0.0/16', 'fe80::/10'],
  uniquelocal: [
    '10.0.0.0/8',
    '172.16.0.0/12',
    '192.168.0.0/16',
    'fc00::/7',
  ],
};

function parseTrustedSubnet(notation: string): TrustedSubnet {
  const separator = notation.lastIndexOf('/');
  const addressString =
    separator === -1 ? notation : notation.slice(0, separator);

  if (!ipaddr.isValid(addressString)) {
    throw new TypeError(`Invalid trusted proxy address: ${addressString}`);
  }

  let address = ipaddr.parse(addressString);

  if (separator === -1) {
    if (
      address instanceof ipaddr.IPv6 &&
      address.isIPv4MappedAddress()
    ) {
      address = address.toIPv4Address();
    }

    const prefix = address.kind() === 'ipv4' ? 32 : 128;

    return { address, prefix };
  }

  const maxPrefix = address.kind() === 'ipv4' ? 32 : 128;

  const range = notation.slice(separator + 1);
  let prefix: number | null;

  if (/^[0-9]+$/.test(range)) {
    prefix = Number.parseInt(range, 10);
  } else if (address.kind() === 'ipv4' && ipaddr.isValid(range)) {
    const netmask = ipaddr.parse(range);
    prefix =
      netmask.kind() === 'ipv4'
        ? netmask.prefixLengthFromSubnetMask()
        : null;
  } else {
    prefix = null;
  }

  if (
    prefix === null ||
    !Number.isInteger(prefix) ||
    prefix < 0 ||
    prefix > maxPrefix
  ) {
    throw new TypeError(`Invalid trusted proxy range: ${notation}`);
  }

  return { address, prefix };
}

function compileTrustedProxies(proxies: string[]): TrustedSubnet[] {
  return proxies.flatMap(proxy => {
    const ranges = TRUSTED_PROXY_RANGES[proxy] ?? [proxy];

    return ranges.map(parseTrustedSubnet);
  });
}

function isTrustedProxy(
  candidate: string,
  trustedSubnets: TrustedSubnet[],
): boolean {
  if (!ipaddr.isValid(candidate)) {
    return false;
  }

  let address = ipaddr.parse(candidate);

  // Normalize IPv4-mapped IPv6 candidates to IPv4.
  if (
    address instanceof ipaddr.IPv6 &&
    address.isIPv4MappedAddress()
  ) {
    address = address.toIPv4Address();
  }

  return trustedSubnets.some(subnet => {
    let trustedAddress = address;

    if (address.kind() !== subnet.address.kind()) {
      // IPv4 candidates may match IPv4-mapped IPv6 subnets
      // only when the subnet prefix covers the mapped marker.
      if (
        subnet.address instanceof ipaddr.IPv6 &&
        subnet.prefix >= 96 &&
        subnet.address.isIPv4MappedAddress() &&
        address.kind() === 'ipv4'
      ) {
        trustedAddress = ipaddr.parse(`::ffff:${address.toString()}`);
      } else {
        return false;
      }
    } else if (
      address instanceof ipaddr.IPv6 &&
      subnet.address instanceof ipaddr.IPv6 &&
      subnet.address.isIPv4MappedAddress() &&
      subnet.prefix >= 96
    ) {
      // Native IPv6 candidates must not match mapped IPv6 subnets.
      return false;
    }

    return trustedAddress.match(subnet.address, subnet.prefix);
  });
}

export function validateAuthHeader(req: Request) {
  // fallback to trustedProxies when trustedAuthProxies not set
  const configuredTrustedAuthProxies: string[] = config
    .get('trustedAuthProxies')
    .map(entry => entry.trim())
    .filter(Boolean);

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
  const trustedSubnets = compileTrustedProxies(trustedAuthProxies);
  const matched = isTrustedProxy(peer, trustedSubnets);

  if (matched) {
    console.info(`Header Auth Login permitted from ${peer}`);
    return true;
  } else {
    console.warn(`Header Auth Login attempted from ${peer}`);
    return false;
  }
}
