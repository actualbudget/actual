import { parseAsHttps } from './useMobileAppUrlOpen';

describe('parseAsHttps', () => {
  it('splits a custom-scheme URL into host, path and query', () => {
    const url = parseAsHttps('actualbudget://localhost/openid-cb?token=abc');
    expect(url?.host).toBe('localhost');
    expect(url?.pathname).toBe('/openid-cb');
    expect(url?.search).toBe('?token=abc');
  });

  it.each(['actualbudget:/openid-cb', 'actualbudget:///openid-cb'])(
    'keeps the path of a URL without a host: %s',
    url => {
      expect(parseAsHttps(`${url}?token=abc`)?.pathname).toBe('/openid-cb');
    },
  );

  it('returns null for a host that https does not allow', () => {
    expect(parseAsHttps('actualbudget://local%host/openid-cb')).toBeNull();
  });
});
