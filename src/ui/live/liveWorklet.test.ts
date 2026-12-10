import { describe, expect, it } from 'vitest';
import { LIVE_WORKLET_NAME, LIVE_WORKLET_SOURCE } from './liveWorklet';

/** AudioWorkletGlobalScope の代わりの入れ物で、文字列の中身を動かす */
function load() {
  let Ctor: (new () => Processor) | null = null;
  class FakeBase {
    port: { onmessage: ((e: { data: unknown }) => void) | null } = { onmessage: null };
  }
  interface Processor {
    port: { onmessage: ((e: { data: unknown }) => void) | null };
    process(inputs: unknown[], outputs: Float32Array[][]): boolean;
  }
  new Function('AudioWorkletProcessor', 'registerProcessor', LIVE_WORKLET_SOURCE)(FakeBase, (name: string, c: new () => Processor) => {
    expect(name).toBe(LIVE_WORKLET_NAME);
    Ctor = c;
  });
  const p = new (Ctor as unknown as new () => Processor)();
  const sent: { type: string; played?: number; underruns?: number }[] = [];
  const link: { onmessage: ((m: { data: unknown }) => void) | null; postMessage(m: { type: string }): void } = { onmessage: null, postMessage: (m) => sent.push(m) };
  p.port.onmessage?.({ data: { type: 'connect', port: link } });
  const push = (samples: Float32Array): void => link.onmessage?.({ data: { type: 'audio', samples } });
  const quantum = (): Float32Array => {
    const out = new Float32Array(128);
    p.process([], [[out]]);
    return out;
  };
  const msg = (type: string): void => link.onmessage?.({ data: { type } });
  return { push, quantum, sent, msg };
}

describe('AudioWorklet の輪のバッファ', () => {
  it('溜まるまでは無音で、数えない。溜まったら順に鳴らす', () => {
    const w = load();
    for (let i = 0; i < 16; i++) expect(w.quantum().every((x) => x === 0)).toBe(true);
    expect(w.sent.every((m) => m.underruns === 0)).toBe(true);
    w.push(Float32Array.from({ length: 1024 }, (_, i) => i / 1024));
    const q = w.quantum();
    expect(q[0]).toBe(0);
    expect(q[1]).toBeCloseTo(1 / 1024, 6);
    expect(q[127]).toBeCloseTo(127 / 1024, 6);
  });

  it('1024 フレームごとに played と underruns を知らせる。足りなくなったら数える', () => {
    const w = load();
    w.push(new Float32Array(1024).fill(0.5));
    for (let i = 0; i < 8; i++) w.quantum(); // 1024 フレーム = 1 回目の知らせ
    expect(w.sent.at(-1)).toMatchObject({ type: 'pos', played: 1024, underruns: 0 });
    for (let i = 0; i < 8; i++) w.quantum(); // 空のまま
    expect(w.sent.at(-1)).toMatchObject({ played: 1024, underruns: 8 });
  });

  it('休み中は足りなくても数えない。続けると溜め直す', () => {
    const w = load();
    w.push(new Float32Array(1024).fill(0.5));
    for (let i = 0; i < 8; i++) w.quantum();
    w.msg('pause');
    for (let i = 0; i < 8; i++) w.quantum();
    expect(w.sent.at(-1)).toMatchObject({ underruns: 0 });
    w.msg('resume');
    w.push(new Float32Array(512).fill(0.5)); // 溜め直しの途中は無音
    expect(w.quantum().every((x) => x === 0)).toBe(true);
    w.push(new Float32Array(512).fill(0.5));
    expect(w.quantum()[0]).toBe(0.5);
  });
});
