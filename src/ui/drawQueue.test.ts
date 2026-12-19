import { describe, expect, it } from 'vitest';
import { createDrawQueue } from './drawQueue';

function setup(draw?: (item: string) => void) {
  const drawn: string[] = [];
  const pending: (() => void)[] = [];
  const queue = createDrawQueue<string>(
    (item) => {
      draw?.(item);
      drawn.push(item);
    },
    (run) => pending.push(run),
  );
  return { queue, drawn, pending, tick: () => pending.shift()?.() };
}

describe('描画の待ち行列', () => {
  it('足しただけでは描かず、1 回に 1 つずつ、足した順に描く', () => {
    const { queue, drawn, pending, tick } = setup();
    queue.add('a');
    queue.add('b');
    queue.add('a');
    expect(drawn).toEqual([]);
    expect(pending.length).toBe(1);
    tick();
    expect(drawn).toEqual(['a']);
    tick();
    expect(drawn).toEqual(['a', 'b']);
    expect(pending.length).toBe(0);
  });

  it('順番が来る前に外したものは描かない。空になったあとに足しても動く', () => {
    const { queue, drawn, pending, tick } = setup();
    queue.add('a');
    queue.remove('a');
    tick();
    expect(drawn).toEqual([]);
    expect(pending.length).toBe(0);
    queue.add('b');
    tick();
    expect(drawn).toEqual(['b']);
  });

  it('1 つが失敗しても、残りは描く', () => {
    const { queue, drawn, tick } = setup((item) => {
      if (item === 'a') throw new Error('描けない');
    });
    queue.add('a');
    queue.add('b');
    expect(tick).toThrow('描けない');
    tick();
    expect(drawn).toEqual(['b']);
  });
});
