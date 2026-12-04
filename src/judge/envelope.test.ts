import { describe, expect, it } from 'vitest';
import { envelopeBins } from './envelope';
import { ENVELOPE_BINS, envelopeError, envelopeStartBin, judge } from './judge';
import type { Target } from './judge';
import type { SimResult } from '../sim/types';

/** 振れ幅 amp・hz の正弦波を、刻み dt で 0〜duration。 */
function sine(amp: number, hz: number, duration: number, dt: number, phase = 0): { t: Float64Array; v: Float64Array } {
  const n = Math.round(duration / dt) + 1;
  const t = new Float64Array(n);
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    t[i] = i * dt;
    v[i] = amp * Math.sin(2 * Math.PI * hz * t[i] + phase);
  }
  return { t, v };
}

describe('envelopeBins(T219)', () => {
  it('10 周期を 10 区間なら、どの区間も ±1', () => {
    const { t, v } = sine(1, 1000, 0.01, 1e-6);
    const e = envelopeBins(t, v, 0.01, 10);
    for (let i = 0; i < 10; i++) {
      expect(e.hi[i]).toBeCloseTo(1, 4);
      expect(e.lo[i]).toBeCloseTo(-1, 4);
    }
  });

  it('1000 Hz・0.01 s を 200 区間(50 µs)なら、区間の中の生の値の最大・最小そのもの', () => {
    const { t, v } = sine(1, 1000, 0.01, 1e-6);
    const e = envelopeBins(t, v, 0.01, 200);
    expect(e.hi.length).toBe(200);
    for (let i = 0; i < 200; i++) {
      // 区間 i は [i·50 µs, (i+1)·50 µs)。ステップ 50i〜50i+49(最後の区間は 10000 も)
      let hi = -Infinity;
      let lo = Infinity;
      const last = i === 199 ? 10000 : 50 * i + 49;
      for (let k = 50 * i; k <= last; k++) {
        hi = Math.max(hi, v[k]);
        lo = Math.min(lo, v[k]);
      }
      expect(e.hi[i]).toBeCloseTo(hi, 9);
      expect(e.lo[i]).toBeCloseTo(lo, 9);
      expect(e.hi[i]).toBeLessThanOrEqual(1 + 1e-12);
      expect(e.lo[i]).toBeGreaterThanOrEqual(-1 - 1e-12);
    }
    // 山(0.25 ms)を含む区間 5 は 1 に届き、0 を横切る区間 0 は 0〜0.31 だけ
    expect(e.hi[5]).toBeCloseTo(1, 6);
    expect(e.lo[0]).toBeCloseTo(0, 9);
    expect(e.hi[0]).toBeCloseTo(Math.sin(2 * Math.PI * 1000 * 49e-6), 9);
  });

  it('ステップが入らない区間は中央の時刻の補間', () => {
    const t = Float64Array.from([0, 1]);
    const v = Float64Array.from([0, 10]);
    const e = envelopeBins(t, v, 1, 4);
    expect(e.hi[0]).toBe(0);
    expect(e.lo[1]).toBeCloseTo(3.75, 9);
    expect(e.hi[1]).toBeCloseTo(3.75, 9);
    expect(e.hi[3]).toBe(10);
  });
});

describe('envelope の判定(T219)', () => {
  const T = 0.01;
  const goal = sine(1, 1000, T, 1e-6);
  const target: Target = { samples: [new Float64Array(200)], envelope: [envelopeBins(goal.t, goal.v, T, ENVELOPE_BINS)], referenceCost: 0 };
  const run = (v: Float64Array, fromS?: number) =>
    judge({
      spec: { type: 'envelope', tolerance: 0.05, ...(fromS !== undefined ? { fromS } : {}) },
      target,
      result: { times: goal.t, voltages: [new Float64Array(goal.t.length), v], branchCurrents: {}, short: null, warnings: [] } as unknown as SimResult,
      probes: [{ kind: 'voltage', node: 1 }],
      playerCost: 0,
    });

  it('目標と同じ波で誤差 0・精度の星', () => {
    const r = run(goal.v);
    expect(r.error).toBe(0);
    expect(r.passed).toBe(true);
    expect(r.stars.precision).toBe(true);
  });

  it('振れ幅 0.8 倍は式どおり(1000 Hz は区間が周期より短いので 0.1/√2 ≈ 0.071)で不合格', () => {
    const p = sine(0.8, 1000, T, 1e-6);
    const g = target.envelope?.[0];
    if (!g) throw new Error('no envelope');
    const pe = envelopeBins(p.t, p.v, T, ENVELOPE_BINS);
    let sq = 0;
    let max = -Infinity;
    let min = Infinity;
    for (let i = 0; i < ENVELOPE_BINS; i++) {
      sq += (pe.hi[i] - g.hi[i]) ** 2 + (pe.lo[i] - g.lo[i]) ** 2;
      max = Math.max(max, g.hi[i]);
      min = Math.min(min, g.lo[i]);
    }
    const want = Math.sqrt(sq / (2 * ENVELOPE_BINS)) / (max - min);
    const r = run(p.v);
    expect(r.error).toBeCloseTo(want, 12);
    expect(r.error).toBeCloseTo(0.1 / Math.SQRT2, 3);
    expect(r.passed).toBe(false);
  });

  it('区間に周期がまるごと入るキャリア(20 kHz)なら、振れ幅 0.8 倍は 0.1 前後', () => {
    const g = sine(1, 20000, T, 1e-6);
    const p = sine(0.8, 20000, T, 1e-6);
    const goalEnv = envelopeBins(g.t, g.v, T, ENVELOPE_BINS);
    const e = envelopeError(envelopeBins(p.t, p.v, T, ENVELOPE_BINS), goalEnv);
    expect(e).toBeGreaterThan(0.098);
    expect(e).toBeLessThan(0.102);
    expect(envelopeError(envelopeBins(g.t, g.v, T, ENVELOPE_BINS), goalEnv)).toBe(0);
  });

  it('fromS より前の違いは効かない', () => {
    const v = Float64Array.from(goal.v);
    for (let i = 0; i < v.length; i++) if (goal.t[i] < 0.004) v[i] = 5;
    expect(run(v).error).toBeGreaterThan(0.5);
    expect(run(v, 0.004).error).toBe(0);
    expect(envelopeStartBin(200, T, 0.004)).toBe(80);
  });

  it('目標が平らなら分母は |平均|(waveform と同じ)', () => {
    const flat = { hi: new Float64Array(4).fill(2), lo: new Float64Array(4).fill(2) };
    const p = { hi: new Float64Array(4).fill(2.2), lo: new Float64Array(4).fill(2.2) };
    expect(envelopeError(p, flat)).toBeCloseTo(0.1, 12);
  });
});
