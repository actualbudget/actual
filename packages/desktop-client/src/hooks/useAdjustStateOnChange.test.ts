import { useState } from 'react';

import { renderHook } from '@testing-library/react';

import { useAdjustStateOnChange } from './useAdjustStateOnChange';

describe('useAdjustStateOnChange', () => {
  function useDraft(source: string) {
    const [draft, setDraft] = useState('');
    useAdjustStateOnChange(() => setDraft(source.toUpperCase()), [source]);
    return { draft, setDraft };
  }

  it('adjusts on the first render and whenever a dependency changes', () => {
    const { result, rerender } = renderHook(({ source }) => useDraft(source), {
      initialProps: { source: 'a' },
    });
    expect(result.current.draft).toBe('A');

    rerender({ source: 'b' });
    expect(result.current.draft).toBe('B');
  });

  it('keeps local changes while the dependencies stay the same', async () => {
    const { result, rerender } = renderHook(({ source }) => useDraft(source), {
      initialProps: { source: 'a' },
    });
    result.current.setDraft('typed');
    await vi.waitFor(() => expect(result.current.draft).toBe('typed'));

    rerender({ source: 'a' });
    expect(result.current.draft).toBe('typed');
  });

  it('settles when a dependency is a new but equal array on every render', () => {
    const { result } = renderHook(() => {
      const [count, setCount] = useState(0);
      useAdjustStateOnChange(() => setCount(value => value + 1), [[]]);
      return count;
    });
    expect(result.current).toBe(1);
  });
});
