import { send } from '@actual-app/core/platform/client/connection';
import type { File } from '@actual-app/core/types/file';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { pushModal } from '#modals/modalsSlice';

import { DeleteFileModal } from './DeleteFileModal';

// The test setup has loaded the store and its actions already, with the
// real connection: start over, so that the delete action meets the mock
vi.hoisted(vi.resetModules);

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen: vi.fn(),
  unlisten: vi.fn(),
}));

type DeleteResult = 'ok' | 'fail' | 'opfs-unavailable';

const syncedFile = {
  id: 'budget-id',
  name: 'Personal',
  cloudFileId: 'cloud-id',
  groupId: 'group-id',
  hasKey: true,
  state: 'synced',
  owner: 'someone-else',
  usersWithAccess: [],
} satisfies File;

const localFile = {
  id: 'budget-id',
  name: 'Personal',
  hasKey: false,
  state: 'local',
} satisfies File;

// Answers each delete with the next result, and the lookups around it
function mockBackend(deleteResults: (DeleteResult | Promise<DeleteResult>)[]) {
  const sendMock = vi.mocked(
    send as (name: string, args?: unknown) => Promise<unknown>,
  );
  sendMock.mockImplementation(async name => {
    if (name === 'delete-budget') {
      return deleteResults.shift();
    }
    if (name === 'storage-info') {
      return { backend: 'memory-idb', opfsError: 'SecurityError: refused' };
    }
    return [];
  });
  return sendMock;
}

function renderModal(file: File) {
  const queryClient = createTestQueryClient();
  const store = configureTestAppStore({ queryClient });
  store.dispatch(
    pushModal({ modal: { name: 'delete-budget', options: { file } } }),
  );
  render(
    <TestProviders queryClient={queryClient} store={store}>
      <DeleteFileModal file={file} />
    </TestProviders>,
  );
  return store;
}

beforeEach(() => {
  vi.mocked(send).mockReset();
});

describe('DeleteFileModal', () => {
  it('explains a copy the browser keeps out of reach and removes it once asked to', async () => {
    const user = userEvent.setup();
    const sendMock = mockBackend(['opfs-unavailable', 'ok']);
    const store = renderModal(syncedFile);

    await user.click(
      await screen.findByRole('button', { name: 'Delete file locally' }),
    );

    // Nothing was deleted: the dialog says why and stays open
    expect(
      await screen.findByText(/not letting Actual use its private file system/),
    ).toBeVisible();
    expect(
      screen.getByText('The browser reported: SecurityError: refused'),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Delete file locally' }),
    ).not.toBeInTheDocument();
    expect(store.getState().modals.modalStack).toHaveLength(1);
    expect(sendMock).toHaveBeenCalledWith('delete-budget', {
      id: 'budget-id',
      cloudFileId: undefined,
      shouldAbandonUnreachable: undefined,
    });

    await user.click(
      screen.getByRole('button', { name: 'Remove from this device' }),
    );

    await waitFor(() =>
      expect(store.getState().modals.modalStack).toHaveLength(0),
    );
    expect(sendMock).toHaveBeenCalledWith('delete-budget', {
      id: 'budget-id',
      cloudFileId: undefined,
      shouldAbandonUnreachable: true,
    });
    expect(store.getState().notifications.notifications).toEqual([]);
  });

  it('leaves an unreachable copy alone when the file is not known to be on a server', async () => {
    const user = userEvent.setup();
    mockBackend(['opfs-unavailable']);
    const store = renderModal(localFile);

    await user.click(
      await screen.findByRole('button', { name: 'Delete file locally' }),
    );

    expect(
      await screen.findByText(/cannot confirm that this file is on a server/),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Remove from this device' }),
    ).not.toBeInTheDocument();
    expect(store.getState().modals.modalStack).toHaveLength(1);
  });

  it('keeps focus on Close when the recovery message appears', async () => {
    const user = userEvent.setup();
    let completeDeletion!: (result: DeleteResult) => void;
    const deletion = new Promise<DeleteResult>(resolve => {
      completeDeletion = resolve;
    });
    mockBackend([deletion]);
    const store = renderModal(localFile);

    await user.click(
      await screen.findByRole('button', { name: 'Delete file locally' }),
    );
    await user.tab();
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();

    completeDeletion('opfs-unavailable');
    await screen.findByText(/not letting Actual use its private file system/);
    expect(close).toHaveFocus();

    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(store.getState().modals.modalStack).toHaveLength(0),
    );
  });

  it('says so when a delete fails', async () => {
    const user = userEvent.setup();
    mockBackend(['fail']);
    const store = renderModal(localFile);

    await user.click(
      await screen.findByRole('button', { name: 'Delete file locally' }),
    );

    await waitFor(() =>
      expect(store.getState().modals.modalStack).toHaveLength(0),
    );
    expect(
      store
        .getState()
        .notifications.notifications.map(notification => notification.message),
    ).toEqual(['Failed to delete Personal.']);
  });
});
