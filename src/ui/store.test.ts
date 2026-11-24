import { describe, expect, it, vi } from 'vitest';
import { createStore } from './store';

describe('createStore', () => {
  it('初期状態を返し、setState で更新する', () => {
    const store = createStore({ n: 0 });
    expect(store.getState()).toEqual({ n: 0 });
    store.setState((s) => ({ n: s.n + 1 }));
    expect(store.getState()).toEqual({ n: 1 });
  });

  it('購読者に新旧の状態を通知する', () => {
    const store = createStore({ n: 0 });
    const listener = vi.fn();
    store.subscribe(listener);
    store.setState(() => ({ n: 5 }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ n: 5 }, { n: 0 });
  });

  it('解除後は通知されない', () => {
    const store = createStore(0);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.setState((n) => n + 1);
    unsubscribe();
    store.setState((n) => n + 1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState()).toBe(2);
  });

  it('同じ参照を返す更新では通知しない', () => {
    const initial = { n: 0 };
    const store = createStore(initial);
    const listener = vi.fn();
    store.subscribe(listener);
    store.setState((s) => s);
    expect(listener).not.toHaveBeenCalled();
  });

  it('複数の購読者がそれぞれ通知され、片方の解除がもう片方に影響しない', () => {
    const store = createStore(0);
    const a = vi.fn();
    const b = vi.fn();
    const unsubA = store.subscribe(a);
    store.subscribe(b);
    unsubA();
    store.setState(() => 1);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('通知中に解除された購読者は、その回では呼ばれない', () => {
    const store = createStore(0);
    const second = vi.fn();
    let unsubSecond = (): void => {};
    store.subscribe(() => unsubSecond());
    unsubSecond = store.subscribe(second);
    store.setState(() => 1);
    expect(second).not.toHaveBeenCalled();
  });
});
