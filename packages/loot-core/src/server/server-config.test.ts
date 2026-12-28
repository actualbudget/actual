import { isValidBaseURL } from './server-config';

describe('isValidBaseURL', () => {
  it('accepts only http(s) addresses', () => {
    expect(isValidBaseURL('https://example.com/budget')).toBe(true);
    expect(isValidBaseURL('http://localhost:5006')).toBe(true);
    expect(isValidBaseURL('capacitor://localhost')).toBe(false);
    expect(isValidBaseURL('not a url')).toBe(false);
  });
});
