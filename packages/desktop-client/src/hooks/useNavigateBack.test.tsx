import type { ReactNode } from 'react';
import { BrowserRouter, useLocation } from 'react-router';

import { act, renderHook } from '@testing-library/react';

import { useNavigate } from '#hooks/useNavigate';

import {
  addBudgetBehindCurrentPage,
  hasPreviousHistoryEntry,
  useNavigateBack,
} from './useNavigateBack';

describe('hasPreviousHistoryEntry', () => {
  it('is false when there is no history state', () => {
    expect(hasPreviousHistoryEntry(null)).toBe(false);
    expect(hasPreviousHistoryEntry(undefined)).toBe(false);
  });

  it('is false when the state has no index', () => {
    expect(hasPreviousHistoryEntry({})).toBe(false);
    expect(hasPreviousHistoryEntry({ usr: { foo: 1 } })).toBe(false);
  });

  it('is false for the first entry', () => {
    expect(hasPreviousHistoryEntry({ idx: 0 })).toBe(false);
  });

  it('is false for a malformed index', () => {
    expect(hasPreviousHistoryEntry({ idx: '1' })).toBe(false);
    expect(hasPreviousHistoryEntry({ idx: -1 })).toBe(false);
    expect(hasPreviousHistoryEntry({ idx: Number.NaN })).toBe(false);
    expect(hasPreviousHistoryEntry('idx')).toBe(false);
  });

  it('is true for a later entry', () => {
    expect(hasPreviousHistoryEntry({ idx: 1 })).toBe(true);
    expect(hasPreviousHistoryEntry({ idx: 7, usr: null })).toBe(true);
  });
});

describe('addBudgetBehindCurrentPage', () => {
  function waitForPopState() {
    return new Promise(resolve =>
      window.addEventListener('popstate', resolve, { once: true }),
    );
  }

  it('puts a budget entry that Back can reach behind the current page', async () => {
    window.history.replaceState(
      { usr: { from: 'shortcut' }, key: 'form', idx: 0 },
      '',
      '/transactions/new?amount=12.34#top',
    );
    expect(hasPreviousHistoryEntry(window.history.state)).toBe(false);

    addBudgetBehindCurrentPage();

    expect(window.location.pathname).toBe('/transactions/new');
    expect(window.location.search).toBe('?amount=12.34');
    expect(window.location.hash).toBe('#top');
    expect(window.history.state).toEqual({
      usr: { from: 'shortcut' },
      key: 'form',
      idx: 1,
    });
    expect(hasPreviousHistoryEntry(window.history.state)).toBe(true);

    const popped = waitForPopState();
    window.history.back();
    await popped;

    expect(window.location.pathname).toBe('/budget');
    expect(window.history.state).toMatchObject({ usr: null, idx: 0 });
    expect(hasPreviousHistoryEntry(window.history.state)).toBe(false);
  });

  it.each([
    ['there is no history state', null],
    ['the history state is not an object', 'idx'],
  ])('still records the index when %s', (_, state) => {
    window.history.replaceState(state, '', '/transactions/new');

    addBudgetBehindCurrentPage();

    expect(window.history.state).toEqual({ idx: 1 });
    expect(hasPreviousHistoryEntry(window.history.state)).toBe(true);
  });
});

describe('useNavigateBack', () => {
  function renderNavigateBack(path: string) {
    window.history.replaceState({ usr: null, key: 'first', idx: 0 }, '', path);

    return renderHook(
      () => ({
        navigateBack: useNavigateBack(),
        navigate: useNavigate(),
        location: useLocation(),
      }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <BrowserRouter>{children}</BrowserRouter>
        ),
      },
    ).result;
  }

  it('replaces a page with no earlier entry with the budget', () => {
    const result = renderNavigateBack('/categories/uncategorized');

    act(() => result.current.navigateBack());

    expect(result.current.location.pathname).toBe('/budget');
    expect(hasPreviousHistoryEntry(window.history.state)).toBe(false);
  });

  it('can open the replaced page again from the budget', () => {
    const result = renderNavigateBack('/categories/uncategorized');

    act(() => result.current.navigateBack());
    act(() => {
      void result.current.navigate('/categories/uncategorized');
    });

    expect(result.current.location.pathname).toBe('/categories/uncategorized');
    expect(hasPreviousHistoryEntry(window.history.state)).toBe(true);
  });
});
