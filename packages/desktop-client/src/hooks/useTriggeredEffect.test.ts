import { renderHook } from '@testing-library/react';

import { useTriggeredEffect } from './useTriggeredEffect';

describe('useTriggeredEffect', () => {
  it('runs the latest effect only when a trigger changes', () => {
    const runs: string[] = [];
    const { rerender, unmount } = renderHook(
      ({ trigger, value }) =>
        useTriggeredEffect(() => {
          runs.push(value);
          return () => {
            runs.push(`clean up ${value}`);
          };
        }, [trigger]),
      { initialProps: { trigger: 1, value: 'a' } },
    );
    expect(runs).toEqual(['a']);

    rerender({ trigger: 1, value: 'b' });
    expect(runs).toEqual(['a']);

    rerender({ trigger: 2, value: 'c' });
    expect(runs).toEqual(['a', 'clean up a', 'c']);

    unmount();
    expect(runs).toEqual(['a', 'clean up a', 'c', 'clean up c']);
  });
});
