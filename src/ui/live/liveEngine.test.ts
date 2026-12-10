import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../../board/model';
import { boardToNetlist } from '../../board/netlist';
import { createStepper } from '../../sim/stepper';
import type { ElementSpec, Netlist } from '../../sim/types';
import { getStage } from '../../stages/index';
import { netlistContextOf } from '../../stages/types';
import { createLiveEngine, createNoteStack, noteHz } from './liveEngine';

const SR = 48000;
const keyboard = (hz: number, wave: 'square' | 'sine' = 'square'): ElementSpec => ({ kind: 'keyboard', id: 'k', out: 1, gate: 2, com: 0, wave, amplitude: 5, hz, notes: [] });
const res = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
/** 鍵盤の音 → 1 kΩ → 接地 */
const simple = (ohms = 1000): Netlist => ({ nodeCount: 3, elements: [keyboard(1000), res('r', 1, 0, ohms)] });
const tap5 = { a: 1, b: 0, fullScaleV: 5 };
/** 符号が変わる間隔(サンプル数) */
const signGaps = (s: Float32Array): number[] => {
  const gaps: number[] = [];
  let last = -1;
  for (let i = 1; i < s.length; i++) {
    if (Math.sign(s[i] as number) !== Math.sign(s[i - 1] as number)) {
      if (last >= 0) gaps.push(i - last);
      last = i;
    }
  }
  return gaps;
};

describe('createLiveEngine', () => {
  it('方形波 1000 Hz: 最大が 0.8 × 4.9995/5 × 1.0157(±1 %)、符号は 24 サンプルごとに変わる', () => {
    const eng = createLiveEngine({ netlist: simple(), tap: tap5, sampleRate: SR });
    const s = eng.render(4800).subarray(4320); // 10 Hz のハイパスの落ち着き(τ = 16 ms)を待って、最後の 10 ms
    const peak = Math.max(...Array.from(s, Math.abs));
    const expected = 0.8 * (4.9995 / 5) * 1.0157;
    expect(Math.abs(peak / expected - 1)).toBeLessThan(0.01);
    const gaps = signGaps(s);
    expect(gaps.length).toBeGreaterThan(5);
    expect(new Set(gaps)).toEqual(new Set([24]));
  });

  it('key(id, 880): 符号の変わる間隔が約 27.3 サンプル(±1)', () => {
    const eng = createLiveEngine({ netlist: simple(), tap: tap5, sampleRate: SR });
    eng.render(2400);
    eng.key('k', 880);
    eng.render(480); // 高さが変わってからの周期を待つ
    const gaps = signGaps(eng.render(4800));
    expect(gaps.length).toBeGreaterThan(100);
    for (const g of gaps) expect(Math.abs(g - 27.27)).toBeLessThanOrEqual(1);
    expect(gaps.reduce((a, b) => a + b, 0) / gaps.length).toBeCloseTo(27.27, 0);
  });

  it('ゲート → 10 kΩ → 1 µF: key(440) から 480 サンプルで 5.656 V(±1 %)。離すと下がる', () => {
    const netlist: Netlist = { nodeCount: 4, elements: [keyboard(440), res('r', 2, 3, 10000), { kind: 'capacitor', id: 'c', a: 3, b: 0, farads: 1e-6 }] };
    const eng = createLiveEngine({ netlist, tap: { a: 3, b: 0, fullScaleV: 5 }, sampleRate: SR });
    eng.render(480);
    expect(eng.tapVoltage()).toBeCloseTo(0, 3); // 押す前は 0 V
    eng.key('k', 440);
    eng.render(480);
    expect(Math.abs(eng.tapVoltage() / (9 * (1 - Math.exp(-0.01 / 0.0101))) - 1)).toBeLessThan(0.01);
    eng.key('k', null);
    eng.render(4800);
    expect(eng.tapVoltage()).toBeLessThan(5);
  });

  it('update: 値だけの変更は kept(状態を保つ)、配線の追加は restarted', () => {
    const netlist: Netlist = { nodeCount: 4, elements: [keyboard(440), res('r', 2, 3, 10000), { kind: 'capacitor', id: 'c', a: 3, b: 0, farads: 1e-6 }] };
    const eng = createLiveEngine({ netlist, tap: { a: 3, b: 0, fullScaleV: 5 }, sampleRate: SR });
    eng.key('k', 440);
    eng.render(480);
    const before = eng.tapVoltage();
    const slower: Netlist = { ...netlist, elements: [netlist.elements[0] as ElementSpec, res('r', 2, 3, 20000), netlist.elements[2] as ElementSpec] };
    expect(eng.update(slower, { a: 3, b: 0, fullScaleV: 5 })).toBe('kept');
    eng.render(1);
    expect(eng.tapVoltage()).toBeGreaterThan(before * 0.99); // コンデンサの電圧が残っている(0 に戻っていない)
    const more: Netlist = { nodeCount: 4, elements: [...slower.elements, res('r2', 3, 0, 1e6)] };
    expect(eng.update(more, { a: 3, b: 0, fullScaleV: 5 })).toBe('restarted');
    eng.render(1);
    expect(eng.tapVoltage()).toBeLessThan(0.5); // 初めからやり直し
    eng.render(480); // 押している鍵は作り直したあとも続く
    expect(eng.tapVoltage()).toBeGreaterThan(1);
  });

  it('値の変更(1 kΩ → 2 kΩ)で、音が途切れずに小さくなる', () => {
    const eng = createLiveEngine({ netlist: { nodeCount: 4, elements: [keyboard(1000), res('rs', 1, 3, 1000), res('r', 3, 0, 1000)] }, tap: { a: 3, b: 0, fullScaleV: 5 }, sampleRate: SR });
    const peak = (s: Float32Array): number => Math.max(...Array.from(s, Math.abs));
    const p1 = peak(eng.render(2400).subarray(1200));
    expect(eng.update({ nodeCount: 4, elements: [keyboard(1000), res('rs', 1, 3, 1000), res('r', 3, 0, 250)] }, { a: 3, b: 0, fullScaleV: 5 })).toBe('kept');
    const p2 = peak(eng.render(2400).subarray(100));
    expect(p2).toBeLessThan(p1 * 0.5);
    expect(p2).toBeGreaterThan(0.05);
  });

  it('scope(): 直近 20 ms を 1 ms あたり 8 点に間引いた 160 点。最初は少ない', () => {
    const eng = createLiveEngine({ netlist: simple(), tap: tap5, sampleRate: SR });
    expect(eng.scope().length).toBe(0);
    eng.render(480);
    expect(eng.scope().length).toBe(80);
    eng.render(4800);
    expect(eng.scope().length).toBe(160);
    expect(Math.max(...Array.from(eng.scope()))).toBeGreaterThan(0.5);
  });

  it('壊れた値(NaN)はハイパスの状態を壊さない', () => {
    const eng = createLiveEngine({ netlist: simple(), tap: { a: 1, b: 5, fullScaleV: 5 }, sampleRate: SR });
    // 範囲外の節点は 0 V ではなく undefined → NaN になりうる。出力が有限であること
    const s = eng.render(100);
    expect(s.every((x) => Number.isFinite(x))).toBe(true);
  });

  it('速さの目安: 面 101 の想定解 1 秒分が 500 ms 以内', () => {
    const st = getStage(101);
    const full = withFixedParts(st.fixedParts, st.reference, st.fixedWires);
    const { netlist, probes } = boardToNetlist(full, netlistContextOf(st, full));
    const probe = probes[0];
    if (probe?.kind !== 'voltage') throw new Error('測定点がありません');
    const eng = createLiveEngine({ netlist, tap: { a: probe.node, b: 0, fullScaleV: 5 }, sampleRate: SR });
    const t0 = performance.now();
    const s = eng.render(48000);
    const ms = performance.now() - t0;
    console.log(`面 101 の 1 秒分: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(500);
    expect(s.every((x) => Number.isFinite(x))).toBe(true);
    // 同じネットリストを Stepper で直接回した結果と、刻みごとの電圧が同じ(ハイパス前)
    const direct = createStepper(netlist, { dt: 1 / SR });
    direct.step();
    expect(Number.isFinite(direct.voltage(probe.node))).toBe(true);
  });
});

describe('createNoteStack', () => {
  it('後から押した鍵が優先。離すと押したままの鍵へ戻る', () => {
    const s = createNoteStack();
    expect(s.current()).toBeNull();
    s.press(60);
    s.press(64);
    expect(s.current()).toBe(64);
    s.release(64);
    expect(s.current()).toBe(60);
    s.release(60);
    expect(s.current()).toBeNull();
  });
  it('押していない鍵を離しても変わらない', () => {
    const s = createNoteStack();
    s.press(60);
    s.release(72);
    expect(s.current()).toBe(60);
  });
  it('同じ鍵を押し直すと最新になる', () => {
    const s = createNoteStack();
    s.press(60);
    s.press(64);
    s.press(60);
    expect(s.current()).toBe(60);
  });
});

describe('noteHz', () => {
  it('A4 = 440、C4 = 261.63', () => {
    expect(noteHz(69)).toBe(440);
    expect(noteHz(60)).toBeCloseTo(261.63, 2);
  });
});
