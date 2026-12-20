import { isCleartextRemoteUrl } from './isCleartextRemoteUrl';

describe('isCleartextRemoteUrl', () => {
  it.each([
    ['http://example.com', true],
    ['HTTP://Example.com:5006/path', true],
    ['http://192.168.1.10:5006', true],
    ['https://example.com', false],
    ['http://localhost:5006', false],
    ['http://127.0.0.1:5006', false],
    ['http://[::1]:5006', false],
    ['not a url', false],
  ])('%s -> %s', (url, expected) => {
    expect(isCleartextRemoteUrl(url)).toBe(expected);
  });
});
