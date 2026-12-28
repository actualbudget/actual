import { send } from '@actual-app/core/platform/client/connection';
import type { ServerEvents } from '@actual-app/core/types/server-events';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { ImportActualModal } from './ImportActualModal';
import { ImportYNAB4Modal } from './ImportYNAB4Modal';
import { ImportYNAB5Modal } from './ImportYNAB5Modal';

// The test setup has loaded the store and its actions already, with the
// real connection: start over, so that the import action meets the mock
vi.hoisted(vi.resetModules);

const { listen, navigate } = vi.hoisted(() => ({
  listen: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('#hooks/useNavigate', () => ({ useNavigate: () => navigate }));

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen,
  unlisten: vi.fn(),
}));

type ImportResult = { error?: string; meta?: unknown };

function mockImportResult(result: ImportResult | Promise<ImportResult>) {
  vi.mocked(
    send as (name: string, args?: unknown) => Promise<unknown>,
  ).mockImplementation(async name => (name === 'import-budget' ? result : {}));
}

async function selectFile(Modal: typeof ImportYNAB4Modal) {
  const queryClient = createTestQueryClient();
  const store = configureTestAppStore({ queryClient });
  render(
    <TestProviders queryClient={queryClient} store={store}>
      <Modal />
    </TestProviders>,
  );
  await userEvent.click(screen.getByRole('button', { name: /select/i }));
  return store;
}

describe('budget import modals', () => {
  beforeEach(() => {
    navigate.mockClear();
    vi.stubGlobal('Actual', {
      ...window.Actual,
      openFileDialog: async () => ['/some-file'],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['YNAB4', ImportYNAB4Modal, 'not-ynab4', /select a compressed ynab4 zip/],
    ['nYNAB', ImportYNAB5Modal, 'not-ynab5', /select a JSON file exported/],
    ['Actual', ImportActualModal, 'not-zip-file', /select an unencrypted/],
    [
      'Actual metadata',
      ImportActualModal,
      'invalid-meta-file',
      /metadata file/,
    ],
  ])(
    'explains why the %s import failed and stays on the page',
    async (_name, Modal, error, message) => {
      mockImportResult({ error });

      const store = await selectFile(Modal);

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(navigate).not.toHaveBeenCalled();
      // The store notifies about it too: in words, not with the error code
      expect(store.getState().notifications.notifications).toMatchObject([
        { message: expect.stringMatching(message) },
      ]);
    },
  );

  it.each([
    ['YNAB4', ImportYNAB4Modal],
    ['nYNAB', ImportYNAB5Modal],
    ['Actual', ImportActualModal],
  ])('opens the budget after a successful %s import', async (_name, Modal) => {
    mockImportResult({});

    await selectFile(Modal);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/budget'));
  });

  it('shows a general message for an error it does not know', async () => {
    mockImportResult({ error: 'something-new' });

    await selectFile(ImportYNAB4Modal);

    expect(await screen.findByText(/unknown error/)).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('can import a valid file after a failed attempt', async () => {
    mockImportResult({ error: 'not-ynab4' });
    await selectFile(ImportYNAB4Modal);
    const message = await screen.findByText(/select a compressed ynab4 zip/);

    let finishRetry: ((result: ImportResult) => void) | undefined;
    mockImportResult(
      new Promise(resolve => {
        finishRetry = resolve;
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: /select/i }));

    await waitFor(() => expect(message).not.toBeInTheDocument());
    expect(screen.getByText('Import from YNAB4')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();

    finishRetry?.({});
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/budget'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('explains which limit an oversized Actual export is over', async () => {
    mockImportResult({
      error: 'zip-too-large',
      meta: { zipReason: 'archive-size', maxSize: 100 * 1024 * 1024 },
    });

    await selectFile(ImportActualModal);

    expect(
      await screen.findByText(/maximum supported size of 100 MB/),
    ).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows a general message when the failure comes without one', async () => {
    vi.mocked(send).mockRejectedValue(new Error(''));

    await selectFile(ImportYNAB4Modal);

    expect(await screen.findByText(/unknown error/)).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['YNAB4', ImportYNAB4Modal],
    ['nYNAB', ImportYNAB5Modal],
  ])('clears the progress when a %s import fails', async (_name, Modal) => {
    let reportProgress:
      | ((progress: ServerEvents['import-progress']) => void)
      | undefined;
    listen.mockImplementation(
      (name: string, handler: typeof reportProgress) => {
        if (name === 'import-progress') {
          reportProgress = handler;
        }
        return vi.fn();
      },
    );
    let finishImport: ((result: ImportResult) => void) | undefined;
    mockImportResult(
      new Promise(resolve => {
        finishImport = resolve;
      }),
    );
    await selectFile(Modal);

    act(() =>
      reportProgress?.({
        step: 'accounts',
        current: 1,
        total: 2,
        overallCurrent: 1,
        overallTotal: 10,
      }),
    );
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    finishImport?.({ error: 'something-new' });

    expect(await screen.findByText(/unknown error/)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
