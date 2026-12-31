import { createApp } from './app';

type FirstHandlers = { 'first/get': () => number };
type SecondHandlers = { 'second/get': () => string };

describe('App.combine', () => {
  it('registers the handlers of every combined app', () => {
    const first = createApp<FirstHandlers>();
    first.method('first/get', () => 1);
    const second = createApp<SecondHandlers>();
    second.method('second/get', () => 'two');

    const main = createApp<FirstHandlers & SecondHandlers>();
    main.combine(first, second);

    expect(main.handlers['first/get']()).toBe(1);
    expect(main.handlers['second/get']()).toBe('two');
  });

  it('only accepts apps whose handlers the combining app has', () => {
    const main = createApp<FirstHandlers>();

    const withExtraName = createApp<FirstHandlers & SecondHandlers>();
    // @ts-expect-error second/get is not a handler of the combining app
    main.combine(withExtraName);

    const withOtherSignature = createApp<{ 'first/get': () => string }>();
    // @ts-expect-error first/get returns a number in the combining app
    main.combine(withOtherSignature);

    expect(main.handlers).toEqual({});
  });

  it('rejects two apps with the same method name', () => {
    const first = createApp<FirstHandlers>();
    first.method('first/get', () => 1);
    const duplicate = createApp<FirstHandlers>();
    duplicate.method('first/get', () => 2);

    const main = createApp<FirstHandlers>();

    expect(() => main.combine(first, duplicate)).toThrow(
      'Conflicting method name, names must be globally unique: first/get',
    );
  });

  it('runs the services of combined apps', async () => {
    const unlisten = vi.fn();
    const service = vi.fn(() => unlisten);
    const first = createApp<FirstHandlers>();
    first.service(service);

    const main = createApp<FirstHandlers>();
    main.combine(first);
    main.startServices();
    expect(service).toHaveBeenCalledTimes(1);

    await main.stopServices();
    expect(unlisten).toHaveBeenCalledTimes(1);
  });

  it('forwards events to the listeners of combined apps', () => {
    const listener = vi.fn();
    const wildcardListener = vi.fn();
    const first = createApp<FirstHandlers>();
    first.events.on('load-budget', listener);
    first.events.on('*', wildcardListener);

    const main = createApp<FirstHandlers>();
    main.combine(first);
    main.events.emit('load-budget', { id: 'budget-id' });

    expect(listener).toHaveBeenCalledWith({ id: 'budget-id' });
    expect(wildcardListener).toHaveBeenCalledWith('load-budget', {
      id: 'budget-id',
    });
  });
});
