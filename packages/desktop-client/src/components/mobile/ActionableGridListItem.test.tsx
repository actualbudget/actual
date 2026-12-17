import { GridList } from 'react-aria-components';

import { act, cleanup, render } from '@testing-library/react';
import { useDrag } from '@use-gesture/react';

import {
  hapticThresholdCrossed,
  hapticThresholdDeactivated,
} from '#util/haptics';

import { ActionableGridListItem } from './ActionableGridListItem';

vi.mock('#util/haptics', () => ({
  hapticThresholdCrossed: vi.fn(),
  hapticThresholdDeactivated: vi.fn(),
}));
vi.mock('@use-gesture/react', () => ({ useDrag: vi.fn(() => () => ({})) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('gives feedback once per crossing in either direction, but not on release', () => {
  render(
    <GridList aria-label="Items">
      <ActionableGridListItem
        value={{ id: 'item' }}
        textValue="Item"
        actions={<button>Delete</button>}
      >
        Item
      </ActionableGridListItem>
    </GridList>,
  );
  const onDrag = vi.mocked(useDrag).mock.calls[0][0];
  function drag(mx: number, first = false, active = true) {
    void act(() =>
      onDrag({
        active,
        first,
        movement: [mx, 0],
        velocity: [0, 0],
      } as Parameters<typeof onDrag>[0]),
    );
  }
  drag(0, true);
  drag(-51);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(1);
  drag(-80);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(1);
  expect(hapticThresholdDeactivated).not.toHaveBeenCalled();
  drag(-40);
  expect(hapticThresholdDeactivated).toHaveBeenCalledTimes(1);
  drag(-20);
  expect(hapticThresholdDeactivated).toHaveBeenCalledTimes(1);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(1);
  drag(-60);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(2);
  drag(-40, false, false);
  expect(hapticThresholdDeactivated).toHaveBeenCalledTimes(1);
  expect(hapticThresholdCrossed).toHaveBeenCalledTimes(2);
});
