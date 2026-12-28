import { once, sequential } from './async';

type TestFn = (n: number, options?: { throwError?: boolean }) => Promise<void>;

function timeout(n: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, n));
}

function makeFunction(data: number[]): TestFn {
  return async function fn(n, { throwError = false } = {}) {
    data.push(n);
    await timeout(10);

    if (throwError) {
      throw new Error('throwing error');
    }

    data.push(n);
    await timeout(50);
    data.push(n);
  };
}

describe('async', () => {
  test('sequential fn should force concurrent calls to be in order', async () => {
    const test = async (fn: TestFn) => {
      void fn(1);
      void fn(2);
      await fn(3);
    };

    const data: number[] = [];
    await test(makeFunction(data));
    expect(data).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 3]);

    const seqData: number[] = [];
    await test(sequential(makeFunction(seqData)));
    expect(seqData).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3]);

    expect(data.length).toEqual(seqData.length);
  });

  test('sequential fn should always call function when queue is empty', async () => {
    const test = async (fn: TestFn) => {
      await fn(1);
      await fn(2);
      await fn(3);
    };

    const data: number[] = [];
    await test(makeFunction(data));
    expect(data).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3]);

    const seqData: number[] = [];
    await test(sequential(makeFunction(seqData)));
    expect(seqData).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3]);

    expect(data.length).toEqual(seqData.length);
  });

  test('sequential fn should still flush queue when error is thrown', async () => {
    const test = async (fn: TestFn) => {
      void fn(1);
      fn(2, { throwError: true }).catch(() => {
        // Ignore errors
      });
      await fn(3);
    };

    const data: number[] = [];
    await test(makeFunction(data));
    expect(data).toEqual([1, 2, 3, 1, 3, 1, 3]);

    const seqData: number[] = [];
    await test(sequential(makeFunction(seqData)));
    expect(seqData).toEqual([1, 1, 1, 2, 3, 3, 3]);

    expect(data.length).toEqual(seqData.length);
  });

  test('sequential fn should ignore promise chains in the future', async () => {
    const data: number[] = [];
    const fn = sequential(makeFunction(data));

    let dataAfterFirst: number[] = [];
    let dataAfterSecond: number[] = [];

    const first = fn(1).then(() => {
      // The next call should already have started (so it should have
      // already appended 2 to the end). It shouldn't depend on this
      // promise chain at all (important part being that if any errors
      // happened in here, it wouldn't effect anything else)
      dataAfterFirst = [...data];
    });
    const second = fn(2, { throwError: true }).catch(() => {
      // Same as above
      dataAfterSecond = [...data];
    });
    await fn(3);
    await Promise.all([first, second]);

    expect(dataAfterFirst).toEqual([1, 1, 1, 2]);
    expect(dataAfterSecond).toEqual([1, 1, 1, 2, 3]);
    expect(data).toEqual([1, 1, 1, 2, 3, 3, 3]);
  });

  test('once fn should only be called once', async () => {
    let timesCalled = 0;
    const fn = once(async () => {
      await timeout(200);
      timesCalled++;
    });

    await Promise.all([fn(), fn(), fn()]);

    // It should only have been called once
    expect(timesCalled).toBe(1);

    // Make sure it's called again now that it's done executing
    await Promise.all([fn(), fn()]);
    expect(timesCalled).toBe(2);
  });

  test('once fn should coalesce multiple calls', async () => {
    let timesCalled = 0;
    const fn = once(async () => {
      await timeout(200);
      timesCalled++;
      return {};
    });

    const results = await Promise.all([fn(), fn(), fn()]);

    // It should only have been called once
    expect(timesCalled).toBe(1);

    // The results should all be identical (`toBe` is a strict
    // comparison, like ===)
    expect(results[0]).toBe(results[1]);
    expect(results[0]).toBe(results[2]);
  });
});
