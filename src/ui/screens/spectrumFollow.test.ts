import { describe, expect, it } from 'vitest';
import { createSpectrumFollow } from './spectrumFollow';

function setup(active = true) {
  const frames: (() => void)[] = [];
  const drawn: number[] = [];
  const state = { active };
  const follow = createSpectrumFollow({
    active: () => state.active,
    redraw: (t) => drawn.push(t),
    schedule: (run) => {
      frames.push(run);
      return () => frames.splice(frames.indexOf(run), 1);
    },
  });
  return { follow, frames, drawn, state };
}

describe('createSpectrumFollow', () => {
  it('1 フレームに 1 回、いちばん新しい時刻で描き直す', () => {
    const { follow, frames, drawn } = setup();
    follow.request(0.1);
    follow.request(0.2);
    follow.request(0.3);
    expect(frames).toHaveLength(1);
    frames.shift()?.();
    expect(drawn).toEqual([0.3]);
    follow.request(0.4);
    expect(frames).toHaveLength(1);
  });
  it('active でなければ予約もしない・予約したあと active が外れたら描かない', () => {
    const a = setup(false);
    a.follow.request(0.1);
    expect(a.frames).toHaveLength(0);
    const b = setup();
    b.follow.request(0.1);
    b.state.active = false;
    b.frames.shift()?.();
    expect(b.drawn).toEqual([]);
  });
  it('cancel で予約が消える', () => {
    const { follow, frames } = setup();
    follow.request(0.1);
    follow.cancel();
    expect(frames).toHaveLength(0);
  });
});
