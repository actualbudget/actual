import React from 'react';
import { GridListItem } from 'react-aria-components';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import type { RuleEntity, ScheduleEntity } from '@actual-app/core/types/models';
import { screen } from '@testing-library/react';

import { RulesList } from './rules/RulesList';
import { SchedulesList } from './schedules/SchedulesList';

// jsdom has no layout engine, so the rows are replaced with ones of a known
// height and the few measurements the virtualizer reads are faked below.
vi.mock('./schedules/SchedulesListItem', () => ({
  SchedulesListItem: ({ value }: { value: { id: string } }) => (
    <GridListItem id={value.id} textValue={value.id} />
  ),
}));
vi.mock('./rules/RulesListItem', () => ({
  RulesListItem: ({ value }: { value: { id: string } }) => (
    <GridListItem id={value.id} textValue={value.id} />
  ),
}));

const VIEWPORT_HEIGHT = 600;
const ROW_HEIGHT = 100;
// Slow enough that some rows stay on screen from one step to the next.
const scrollSteps = Array.from({ length: 40 }, (_, index) => (index + 1) * 50);
const ids = Array.from({ length: 100 }, (_, index) => `item-${index}`);

function isScrollContainer(element: Element) {
  const { overflow, overflowY } = window.getComputedStyle(element);
  return [overflow, overflowY].some(value => /auto|scroll/.test(value));
}

function getScrollContainer(element: HTMLElement) {
  let current: HTMLElement | null = element;
  while (current && !isScrollContainer(current)) {
    current = current.parentElement;
  }
  if (!current) {
    throw new Error('The list is not inside a scroll container');
  }
  return current;
}

function mockLayout() {
  vi.stubEnv('VIRT_ON', 'true');
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      // A list that doesn't scroll by itself grows to fit its content.
      return isScrollContainer(this)
        ? VIEWPORT_HEIGHT
        : parseFloat(
            (this.firstElementChild as HTMLElement | null)?.style.height || '0',
          );
    },
  );
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(
    ROW_HEIGHT,
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const parent = this.parentElement;
      const top = parent ? -getScrollContainer(parent).scrollTop : 0;
      return new DOMRect(0, top, 400, this.clientHeight);
    },
  );
}

function getRowPositions() {
  return new Map(
    screen.getAllByRole('row').map(row => {
      const wrapper = row.parentElement as HTMLElement;
      return [row.getAttribute('data-key'), parseFloat(wrapper.style.top)];
    }),
  );
}

function nextFrame() {
  return new Promise(resolve => setTimeout(resolve, 5));
}

describe('mobile list scrolling', () => {
  let container: HTMLElement;
  let root: Root;

  beforeEach(() => {
    mockLayout();
    // Inside `act` the virtualizer measures itself differently than it does in
    // a browser, so these tests render without it.
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
  });
  afterEach(() => {
    flushSync(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([
    [
      'schedules',
      <SchedulesList
        key="schedules"
        schedules={ids.map(id => ({ id, completed: false }) as ScheduleEntity)}
        isLoading={false}
        statuses={new Map()}
        onSchedulePress={vi.fn()}
        onScheduleDelete={vi.fn()}
      />,
    ],
    [
      'rules',
      <RulesList
        key="rules"
        rules={ids.map(id => ({ id }) as RuleEntity)}
        isLoading={false}
        onRulePress={vi.fn()}
        onRuleDelete={vi.fn()}
      />,
    ],
  ])('keeps rows in place while scrolling the %s list', async (_, list) => {
    flushSync(() => root.render(list));
    await nextFrame();
    const scroller = getScrollContainer(screen.getByRole('grid'));

    const movedRows = [];
    let previous = getRowPositions();
    for (const scrollTop of [...scrollSteps, ...[...scrollSteps].reverse()]) {
      scroller.scrollTop = scrollTop;
      scroller.dispatchEvent(new Event('scroll'));
      await nextFrame();

      const current = getRowPositions();
      for (const [id, top] of current) {
        const previousTop = previous.get(id);
        if (previousTop !== undefined && previousTop !== top) {
          movedRows.push({ id, scrollTop, previousTop, top });
        }
      }
      previous = current;
    }

    expect(movedRows).toEqual([]);
  });
});
