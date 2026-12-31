vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

async function openPage() {
  vi.resetModules();
  const { initServer } =
    await import('@actual-app/core/platform/client/connection');
  const { configureTestAppStore, createTestQueryClient } =
    await import('#mocks');
  const slice = await import('./budgetfilesSlice');
  const { loadPrefs } = await import('#prefs/prefsSlice');

  let openBudgetId: string | null = null;
  const requests: Array<{ name: string; args: unknown }> = [];

  initServer({
    'close-budget': async () => {
      requests.push({ name: 'close-budget', args: undefined });
      openBudgetId = null;
      return 'ok';
    },
    'download-budget': async args => {
      requests.push({ name: 'download-budget', args });
      return { id: 'downloaded-budget' };
    },
    'load-budget': async args => {
      requests.push({ name: 'load-budget', args });
      openBudgetId = (args as { id: string }).id;
      return {};
    },
    'load-prefs': async () => (openBudgetId ? { id: openBudgetId } : {}),
    'preferences/get': async () => ({}),
    'load-global-prefs': async () => ({}),
    'get-budgets': async () => [],
    'get-remote-files': async () => [],
  });

  const store = configureTestAppStore({
    queryClient: createTestQueryClient(),
  });

  return {
    ...slice,
    store,
    requests,
    openBudget: async (id: string) => {
      openBudgetId = id;
      await store.dispatch(loadPrefs());
    },
  };
}

describe('reopening a budget after closing one', () => {
  const reload = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    reload.mockReset();
    vi.stubGlobal('location', { ...window.location, reload });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('downloads the budget again after the reload that closing it causes', async () => {
    localStorage.setItem('SharedArrayBufferOverride', 'true');
    const page = await openPage();
    await page.openBudget('my-budget');

    await page.store.dispatch(
      page.closeAndDownloadBudget({
        cloudFileId: 'cloud-id',
        localId: 'my-budget',
      }),
    );

    expect(reload).toHaveBeenCalledTimes(1);
    expect(page.requests.map(({ name }) => name)).toEqual(['close-budget']);

    const reloadedPage = await openPage();
    const isReopened = await reloadedPage.store
      .dispatch(reloadedPage.reopenBudgetAfterReload())
      .unwrap();

    expect(isReopened).toBe(true);
    expect(reloadedPage.requests).toEqual([
      {
        name: 'download-budget',
        args: { cloudFileId: 'cloud-id', localId: 'my-budget' },
      },
      { name: 'load-budget', args: { id: 'downloaded-budget' } },
    ]);
  });

  it('opens the other budget after the reload that closing one causes', async () => {
    localStorage.setItem('SharedArrayBufferOverride', 'true');
    const page = await openPage();
    await page.openBudget('my-budget');

    await page.store.dispatch(
      page.closeAndLoadBudget({ fileId: 'other-budget' }),
    );

    expect(page.requests.map(({ name }) => name)).toEqual(['close-budget']);

    const reloadedPage = await openPage();
    await reloadedPage.store.dispatch(reloadedPage.reopenBudgetAfterReload());

    expect(reloadedPage.requests).toEqual([
      { name: 'load-budget', args: { id: 'other-budget' } },
    ]);
  });

  it('reloads on the start page, so that no redirect closes the key prompt', async () => {
    localStorage.setItem('SharedArrayBufferOverride', 'true');
    window.history.replaceState(null, '', '/budget');
    let reloadedPath: string | null = null;
    reload.mockImplementation(() => {
      reloadedPath = document.location.pathname;
    });
    const page = await openPage();
    await page.openBudget('my-budget');

    await page.store.dispatch(
      page.closeAndDownloadBudget({ cloudFileId: 'cloud-id' }),
    );

    expect(reloadedPath).toBe('/');
  });

  it('starts normally when the remembered budget cannot be read', async () => {
    sessionStorage.setItem('budget-to-reopen', '{');
    const { store, reopenBudgetAfterReload } = await openPage();

    expect(await store.dispatch(reopenBudgetAfterReload()).unwrap()).toBe(
      false,
    );
  });

  it('reopens a budget only once', async () => {
    localStorage.setItem('SharedArrayBufferOverride', 'true');
    const page = await openPage();
    await page.openBudget('my-budget');
    await page.store.dispatch(
      page.closeAndLoadBudget({ fileId: 'other-budget' }),
    );

    const { store, reopenBudgetAfterReload } = await openPage();

    expect(await store.dispatch(reopenBudgetAfterReload()).unwrap()).toBe(true);
    expect(await store.dispatch(reopenBudgetAfterReload()).unwrap()).toBe(
      false,
    );
  });

  it('downloads straight away when closing does not reload the page', async () => {
    const page = await openPage();
    await page.openBudget('my-budget');

    await page.store.dispatch(
      page.closeAndDownloadBudget({ cloudFileId: 'cloud-id' }),
    );

    expect(reload).not.toHaveBeenCalled();
    expect(page.requests.map(({ name }) => name)).toEqual([
      'close-budget',
      'download-budget',
      'load-budget',
    ]);
    expect(
      await page.store.dispatch(page.reopenBudgetAfterReload()).unwrap(),
    ).toBe(false);
  });
});
