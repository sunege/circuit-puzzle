import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD } from '../../board/model';
import type { BoardState } from '../../board/model';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import { createEvalScheduler, THROTTLE_MS } from './evalScheduler';

/** 偽の時計・フレーム・タイマ。 */
function setup(preview: (b: BoardState) => boolean, evalMs: number) {
  let clock = 0;
  let nextId = 1;
  const frames = new Map<number, () => void>();
  const timers = new Map<number, { cb: () => void; at: number }>();
  const done: BoardState[] = [];
  const sched = createEvalScheduler({
    stage: getStage(1),
    quiet: true,
    isPreview: preview,
    evaluate: (stage, b) => {
      clock += evalMs; // 評価に時間がかかったことにする
      return evaluateBoard(stage, b);
    },
    onEvaluated: (_ev, b) => void done.push(b),
    now: () => clock,
    raf: (cb) => (frames.set(nextId, cb), nextId++),
    caf: (id) => void frames.delete(id),
    setTimer: (cb, ms) => (timers.set(nextId, { cb, at: clock + ms }), nextId++),
    clearTimer: (id) => void timers.delete(id),
  });
  return {
    sched,
    done,
    frames,
    timers,
    runFrames() {
      const fs = [...frames.values()];
      frames.clear();
      fs.forEach((f) => f());
    },
    advance(ms: number) {
      clock += ms;
      for (const [id, t] of [...timers]) if (t.at <= clock) (timers.delete(id), t.cb());
    },
  };
}

const board = (): BoardState => ({ ...EMPTY_BOARD });

describe('evalScheduler', () => {
  it('同じフレームの予約は最新の盤面だけ評価する', () => {
    const t = setup(() => false, 1);
    const a = board();
    const b = board();
    t.sched.schedule(a);
    t.sched.schedule(b);
    t.runFrames();
    expect(t.done).toEqual([b]);
  });

  it('軽い面では仮の盤面も毎フレーム評価する', () => {
    const t = setup(() => true, 5);
    for (let i = 0; i < 3; i++) {
      t.sched.schedule(board());
      t.runFrames();
    }
    expect(t.done).toHaveLength(3);
    expect(t.timers.size).toBe(0);
  });

  it('50 ms を超える面では仮の盤面を 150 ms 間隔に間引く', () => {
    const t = setup(() => true, 80);
    t.sched.schedule(board());
    t.runFrames(); // 1 回目(まだ重さが分からない)。評価に 80 ms かかる
    expect(t.done).toHaveLength(1);
    const latest = board();
    t.sched.schedule(board());
    t.sched.schedule(latest);
    t.runFrames();
    expect(t.done).toHaveLength(1); // フレームでは評価しない
    expect(t.timers.size).toBe(1);
    t.advance(THROTTLE_MS); // 十分待てばタイマが走る
    expect(t.done).toEqual([t.done[0], latest]);
  });

  it('確定した盤面は間引かずにすぐ評価する', () => {
    let preview = true;
    const t = setup(() => preview, 80);
    t.sched.schedule(board());
    t.runFrames();
    t.sched.schedule(board());
    expect(t.timers.size).toBe(1);
    preview = false;
    const committed = board();
    t.sched.schedule(committed);
    expect(t.timers.size).toBe(0);
    t.runFrames();
    expect(t.done[t.done.length - 1]).toBe(committed);
  });

  it('hold の間は評価せず、離すと最後の盤面を 1 回だけ評価する(T289)', () => {
    const t = setup(() => true, 1);
    t.sched.hold(true);
    t.sched.schedule(board());
    t.sched.schedule(board());
    const latest = board();
    t.sched.schedule(latest);
    t.runFrames();
    expect(t.done).toHaveLength(0);
    t.sched.hold(false);
    t.runFrames();
    expect(t.done).toEqual([latest]);
    t.runFrames();
    expect(t.done).toHaveLength(1);
  });

  it('盤面を渡さずに hold(true) → hold(false) としても評価しない', () => {
    const t = setup(() => true, 1);
    t.sched.hold(true);
    t.sched.hold(false);
    t.runFrames();
    expect(t.done).toHaveLength(0);
    expect(t.frames.size).toBe(0);
  });

  it('hold の前に予約したフレームも休む。evaluateNow は休んでいても評価する', () => {
    const t = setup(() => true, 1);
    const a = board();
    t.sched.schedule(a);
    t.sched.hold(true);
    t.runFrames();
    expect(t.done).toHaveLength(0);
    const b = board();
    t.sched.evaluateNow(b);
    expect(t.done).toEqual([b]);
    t.sched.hold(false);
    t.runFrames();
    expect(t.done).toEqual([b, a]);
  });

  it('評価ずみの盤面に戻ったら、hold の間に覚えた仮の盤面は評価しない(ドラッグを置けずに戻した)', () => {
    const t = setup(() => true, 1);
    const settled = board();
    t.sched.evaluateNow(settled);
    t.sched.hold(true);
    t.sched.schedule(board()); // ドラッグ中の仮の盤面
    t.sched.schedule(settled); // 置けずに元の盤面へ戻った
    t.sched.hold(false);
    t.runFrames();
    expect(t.done).toEqual([settled]);
  });
});
