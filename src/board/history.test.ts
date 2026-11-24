import { describe, expect, it } from 'vitest';
import { canRedo, canUndo, createHistory, present, push, redo, undo } from './history';

describe('history', () => {
  it('push → undo → redo で状態が戻る', () => {
    let h = createHistory('a');
    h = push(h, 'b');
    h = push(h, 'c');
    expect(present(h)).toBe('c');
    h = undo(h);
    expect(present(h)).toBe('b');
    expect(canRedo(h)).toBe(true);
    h = redo(h);
    expect(present(h)).toBe('c');
    expect(canRedo(h)).toBe(false);
  });
  it('履歴がないときの undo / redo は何もしない', () => {
    const h = createHistory(1);
    expect(canUndo(h)).toBe(false);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });
  it('undo の後に push すると redo の履歴が消える', () => {
    let h = push(push(createHistory('a'), 'b'), 'c');
    h = undo(h);
    h = push(h, 'x');
    expect(canRedo(h)).toBe(false);
    expect(present(h)).toBe('x');
    expect(present(undo(h))).toBe('b');
  });
  it('同じ参照の push は無視する', () => {
    const h = createHistory({ n: 1 });
    expect(push(h, h.present)).toBe(h);
  });
  it('101 件目で最古が捨てられる', () => {
    let h = createHistory(0);
    for (let i = 1; i <= 101; i++) h = push(h, i);
    expect(h.past).toHaveLength(100);
    let steps = 0;
    while (canUndo(h)) {
      h = undo(h);
      steps++;
    }
    expect(steps).toBe(100);
    expect(present(h)).toBe(1); // 0 は捨てられた
  });
  it('元のオブジェクトを書き換えない', () => {
    const h0 = createHistory('a');
    push(h0, 'b');
    expect(h0).toEqual({ past: [], present: 'a', future: [] });
  });
});
