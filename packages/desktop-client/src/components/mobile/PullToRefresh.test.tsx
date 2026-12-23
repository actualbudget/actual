import {
  act,
  cleanup,
  // user-event doesn't dispatch the touch events that a pull listens to
  // oxlint-disable-next-line eslint/no-restricted-imports
  fireEvent,
  render,
  screen,
} from '@testing-library/react';

import { hapticThresholdCrossed } from '#util/haptics';

import { PullToRefresh } from './PullToRefresh';

vi.mock('#util/haptics', () => ({ hapticThresholdCrossed: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('gives feedback once when refresh becomes armed, even after retreat', async () => {
  const onRefresh = vi.fn(() => Promise.resolve());
  render(
    <PullToRefresh onRefresh={onRefresh}>
      <div>Content</div>
    </PullToRefresh>,
  );
  const content = screen.getByText('Content');
  async function move(pageY: number) {
    await act(async () => {
      fireEvent.touchMove(content, { touches: [{ pageY }] });
    });
  }
  fireEvent.touchStart(content, { touches: [{ pageY: 0 }] });
  await move(100);
  expect(hapticThresholdCrossed).not.toHaveBeenCalled();
  await move(170);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(1);
  await move(180);
  await move(100);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(1);
  await move(170);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(1);
  await move(100);
  await act(async () => {
    fireEvent.touchEnd(content);
  });
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(1);
});

it('does not give feedback when pulling is disabled', async () => {
  render(
    <PullToRefresh isPullable={false} onRefresh={() => Promise.resolve()}>
      <div>Content</div>
    </PullToRefresh>,
  );
  const content = screen.getByText('Content');
  fireEvent.touchStart(content, { touches: [{ pageY: 0 }] });
  await act(async () => {
    fireEvent.touchMove(content, { touches: [{ pageY: 200 }] });
    fireEvent.touchEnd(content);
  });
  expect(hapticThresholdCrossed).not.toHaveBeenCalled();
});
