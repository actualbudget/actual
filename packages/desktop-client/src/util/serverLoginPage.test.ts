import { isServerBehindLoginPage } from './serverLoginPage';

describe('isServerBehindLoginPage', () => {
  const globalFetch = vi.fn();

  beforeEach(() => {
    globalFetch.mockReset();
    vi.stubGlobal('fetch', globalFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is true when something answers with a reply that cannot be read', async () => {
    globalFetch.mockResolvedValue({ type: 'opaque' });

    expect(await isServerBehindLoginPage('https://budget.example.org/')).toBe(
      true,
    );
    expect(globalFetch).toHaveBeenCalledWith(
      'https://budget.example.org/account/needs-bootstrap',
      expect.objectContaining({ mode: 'no-cors', cache: 'no-store' }),
    );
  });

  it('is false when nothing answers', async () => {
    globalFetch.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await isServerBehindLoginPage('https://budget.example.org')).toBe(
      false,
    );
  });

  it('is false for the server the app itself was loaded from', async () => {
    globalFetch.mockResolvedValue({ type: 'opaque' });

    expect(await isServerBehindLoginPage(window.location.origin)).toBe(false);
    expect(globalFetch).not.toHaveBeenCalled();
  });
});
