import React, { useRef, useState } from 'react';
import type { ListLayout } from 'react-aria-components';
import { MemoryRouter, Route, Routes } from 'react-router';

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useListScrollRestoration } from './useListScrollRestoration';
import { useNavigate } from './useNavigate';

const CLIENT_HEIGHT = 100;

// jsdom has no layout, so stand in for the virtualizer: every row has a height,
// and the list is as tall as its rows.
let rows: Array<{ key: string; height: number }> = [];
let resizeCallbacks: Set<() => void>;

function getRowInfos() {
  let y = 0;
  return rows.map(({ key, height }) => {
    const rect = { y, maxY: y + height };
    y += height;
    return { key, type: 'item', rect };
  });
}

function createLayout() {
  return {
    virtualizer: { visibleRect: {} },
    getLayoutInfo: (key: string) =>
      getRowInfos().find(info => info.key === key) ?? null,
    getVisibleLayoutInfos: () => {
      const top = getList().scrollTop;
      return getRowInfos().filter(
        ({ rect }) => rect.maxY >= top && rect.y < top + CLIENT_HEIGHT,
      );
    },
  } as unknown as ListLayout<object>;
}

function getList() {
  return screen.getByTestId('list');
}

function getContentHeight() {
  return rows.reduce((total, { height }) => total + height, 0);
}

function setRows(newRows: typeof rows) {
  rows = newRows;
  act(() => resizeCallbacks.forEach(callback => callback()));
}

function scrollTo(scrollTop: number) {
  const list = getList();
  list.scrollTop = scrollTop;
  act(() => {
    list.dispatchEvent(new Event('scroll'));
  });
}

function makeRows(count: number, height: number) {
  return Array.from({ length: count }, (_, i) => ({ key: `row-${i}`, height }));
}

function ListPage({ isReady }: { isReady: boolean }) {
  const navigate = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const [layout] = useState(createLayout);
  useListScrollRestoration({ listRef, layout, isReady });

  return (
    <>
      <div data-testid="list" ref={listRef}>
        <div />
      </div>
      <button onClick={() => void navigate('/edit')}>Edit</button>
    </>
  );
}

function EditPage() {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => void navigate(-1)}>Back</button>
      <button onClick={() => void navigate('/?new')}>Open list</button>
    </>
  );
}

function App({ isReady = true }: { isReady?: boolean }) {
  return (
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<ListPage isReady={isReady} />} />
        <Route path="/edit" element={<EditPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('useListScrollRestoration', () => {
  beforeEach(() => {
    rows = makeRows(20, 50);
    resizeCallbacks = new Set();

    vi.stubGlobal(
      'ResizeObserver',
      class {
        callback: () => void;
        constructor(callback: () => void) {
          this.callback = callback;
        }
        observe() {
          // Observing reports the current size right away
          resizeCallbacks.add(this.callback);
          this.callback();
        }
        disconnect() {
          resizeCallbacks.delete(this.callback);
        }
      },
    );

    // Cap the scroll offset like a browser does
    const scrollTops = new WeakMap<Element, number>();
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(
      CLIENT_HEIGHT,
    );
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
      getContentHeight,
    );
    vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(
      function (this: Element) {
        return Math.min(
          scrollTops.get(this) ?? 0,
          Math.max(0, getContentHeight() - CLIENT_HEIGHT),
        );
      },
    );
    vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(
      function (this: Element, value: number) {
        const max = Math.max(0, getContentHeight() - CLIENT_HEIGHT);
        scrollTops.set(this, Math.min(Math.max(0, value), max));
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function leave() {
    await userEvent.click(screen.getByText('Edit'));
  }

  async function goBack() {
    await userEvent.click(screen.getByText('Back'));
  }

  it('returns to the same position when going back', async () => {
    render(<App />);
    scrollTo(420);
    await leave();
    await goBack();

    expect(getList().scrollTop).toBe(420);
  });

  it('starts at the top when the page is opened again', async () => {
    render(<App />);
    scrollTo(420);
    await leave();
    await userEvent.click(screen.getByText('Open list'));

    expect(getList().scrollTop).toBe(0);
  });

  it('keeps the same rows on screen when row heights change', async () => {
    render(<App />);
    // Row 8 starts at 400, so it is cut off by 20
    scrollTo(420);
    await leave();
    rows = makeRows(20, 60);
    await goBack();
    expect(getList().scrollTop).toBe(8 * 60 + 20);

    // The rows get measured after the list is back
    setRows(makeRows(20, 55));
    expect(getList().scrollTop).toBe(8 * 55 + 20);
  });

  it('lines up with the next row when the first one on screen is gone', async () => {
    render(<App />);
    scrollTo(400);
    await leave();
    rows = rows.filter(({ key }) => key !== 'row-8');
    await goBack();

    // Row 9 was 50 below the top of the list, and now starts at 400
    expect(getList().scrollTop).toBe(350);
  });

  it('stays with the other rows when the first one on screen moved away', async () => {
    render(<App />);
    scrollTo(420);
    await leave();
    // Like editing the date of row 8, which puts it at the end of the list
    const [row] = rows.splice(8, 1);
    rows.push(row);
    await goBack();

    // Row 9 was 30 below the top of the list, and now starts at 400
    expect(getList().scrollTop).toBe(370);
  });

  it('keeps the same rows on screen when the total height stays the same', async () => {
    render(<App />);
    scrollTo(420);
    await leave();
    await goBack();

    // Nothing is resized, the virtualizer only moves the rows in between
    rows = rows.map(({ key, height }) => ({
      key,
      height: key === 'row-0' ? 70 : key === 'row-19' ? 30 : height,
    }));
    await act(async () => {
      getList().firstElementChild?.setAttribute('style', 'top: 20px');
    });
    expect(getList().scrollTop).toBe(440);
  });

  it('waits for the rows that are not loaded yet', async () => {
    render(<App />);
    scrollTo(800);
    await leave();
    rows = makeRows(10, 50);
    await goBack();
    expect(getList().scrollTop).toBe(400);

    setRows(makeRows(20, 50));
    expect(getList().scrollTop).toBe(800);
  });

  it('does not restore until the list is ready', async () => {
    const { rerender } = render(<App />);
    scrollTo(420);
    await leave();
    rerender(<App isReady={false} />);
    await goBack();
    expect(getList().scrollTop).toBe(0);

    rerender(<App />);
    expect(getList().scrollTop).toBe(420);
  });

  it('stops once the user scrolls', async () => {
    render(<App />);
    scrollTo(420);
    await leave();
    await goBack();
    scrollTo(100);

    setRows(makeRows(30, 50));
    expect(getList().scrollTop).toBe(100);
  });

  it('stops waiting for more rows once the user touches the list', async () => {
    render(<App />);
    scrollTo(800);
    await leave();
    rows = makeRows(10, 50);
    await goBack();
    act(() => {
      getList().dispatchEvent(new Event('pointerdown'));
    });

    setRows(makeRows(20, 50));
    expect(getList().scrollTop).toBe(400);
  });

  it('stops waiting for more rows once the list is scrolled without input', async () => {
    render(<App />);
    scrollTo(800);
    await leave();
    rows = makeRows(10, 50);
    await goBack();
    // Like a screen reader does, while no rows are being added
    scrollTo(350);

    setRows(makeRows(20, 50));
    expect(getList().scrollTop).toBe(350);
  });

  it('is not stopped by the virtualizer moving a list that still grows', async () => {
    render(<App />);
    scrollTo(800);
    await leave();
    rows = makeRows(10, 50);
    await goBack();
    // The virtualizer moves the list before the new height is reported
    rows = makeRows(12, 50);
    scrollTo(350);

    setRows(makeRows(20, 50));
    expect(getList().scrollTop).toBe(800);
  });

  it('is not stopped by the list getting shorter', async () => {
    render(<App />);
    scrollTo(800);
    await leave();
    rows = makeRows(10, 50);
    await goBack();

    // The browser moves the list up to its new end and reports a scroll
    rows = makeRows(10, 45);
    act(() => {
      getList().dispatchEvent(new Event('scroll'));
    });
    setRows(makeRows(20, 50));
    expect(getList().scrollTop).toBe(800);
  });
});
