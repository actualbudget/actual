import { listen, send } from '@actual-app/core/platform/client/connection';
import { renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';

import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { addNotification } from '#notifications/notificationsSlice';

import { useTemplateMigration } from './useTemplateMigration';

type SyncListener = (event: { type: string; tables?: string[] }) => void;

let skippedNotice: string | undefined;
const setSkippedNotice = vi.fn((value: string | undefined) => {
  skippedNotice = value;
});

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen: vi.fn(),
}));
vi.mock('#redux', () => ({ useDispatch: () => vi.fn() }));
vi.mock('#notifications/notificationsSlice', () => ({
  addNotification: vi.fn(),
  removeNotification: vi.fn(),
}));
vi.mock('#hooks/useFeatureFlag', () => ({ useFeatureFlag: vi.fn() }));
vi.mock('#hooks/useLocalPref', () => ({
  useLocalPref: () => [skippedNotice, setSkippedNotice],
}));

function emitSyncEvent(event: Parameters<SyncListener>[0]) {
  const [, listener] = vi.mocked(listen).mock.calls[0];
  (listener as SyncListener)(event);
}

function notifiedIds() {
  return vi
    .mocked(addNotification)
    .mock.calls.map(([{ notification }]) => notification.id);
}

describe('useTemplateMigration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    skippedNotice = undefined;
    vi.mocked(listen).mockReturnValue(vi.fn());
    vi.mocked(send).mockResolvedValue({ migrated: [], skipped: [] });
    vi.mocked(useFeatureFlag).mockReturnValue(true);
  });

  it('does not migrate while goal templates are off', () => {
    vi.mocked(useFeatureFlag).mockReturnValue(false);
    renderHook(() => useTemplateMigration());

    emitSyncEvent({ type: 'success', tables: ['notes'] });

    expect(send).not.toHaveBeenCalled();
  });

  it('migrates once the first sync has finished, not before', async () => {
    vi.mocked(send).mockResolvedValue({
      migrated: [{ id: 'cat1', name: 'Groceries' }],
      skipped: [],
    });
    renderHook(() => useTemplateMigration());

    emitSyncEvent({ type: 'start' });
    expect(send).not.toHaveBeenCalled();

    emitSyncEvent({ type: 'success', tables: [] });

    await waitFor(() => expect(addNotification).toHaveBeenCalledTimes(1));
    expect(send).toHaveBeenCalledWith('budget/migrate-note-templates', {});
  });

  it('waits for a successful sync before migrating', async () => {
    renderHook(() => useTemplateMigration());

    emitSyncEvent({ type: 'error' });
    emitSyncEvent({ type: 'unauthorized' });
    expect(send).not.toHaveBeenCalled();

    emitSyncEvent({ type: 'success', tables: [] });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  });

  it('keeps running after a migration fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(vi.fn());
    vi.mocked(send).mockRejectedValueOnce(new Error('closed'));
    renderHook(() => useTemplateMigration());

    emitSyncEvent({ type: 'success', tables: [] });
    await waitFor(() => expect(consoleError).toHaveBeenCalledTimes(1));

    emitSyncEvent({ type: 'success', tables: ['notes'] });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    consoleError.mockRestore();
  });

  it('migrates again only when a later sync brings in notes or categories', async () => {
    renderHook(() => useTemplateMigration());
    emitSyncEvent({ type: 'success', tables: [] });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));

    emitSyncEvent({ type: 'applied', tables: ['notes'] });
    emitSyncEvent({ type: 'success', tables: ['transactions'] });
    expect(send).toHaveBeenCalledTimes(1);

    emitSyncEvent({ type: 'success', tables: ['notes'] });

    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  });

  it('migrates when goal templates are switched on after the first sync', async () => {
    vi.mocked(useFeatureFlag).mockReturnValue(false);
    const { rerender } = renderHook(() => useTemplateMigration());
    emitSyncEvent({ type: 'success', tables: [] });

    vi.mocked(useFeatureFlag).mockReturnValue(true);
    rerender();

    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  });

  it('warns about skipped categories once for the same set of lines', async () => {
    vi.mocked(send).mockResolvedValue({
      migrated: [],
      skipped: [{ id: 'cat1', name: 'Groceries', lines: ['#template oops'] }],
    });
    const { rerender } = renderHook(() => useTemplateMigration());

    emitSyncEvent({ type: 'success', tables: [] });
    await waitFor(() =>
      expect(notifiedIds()).toEqual(['template-migration-skipped']),
    );
    expect(setSkippedNotice).toHaveBeenCalledWith('cat1:#template oops');

    rerender();
    emitSyncEvent({ type: 'success', tables: ['notes'] });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));

    expect(notifiedIds()).toEqual(['template-migration-skipped']);
  });
});
