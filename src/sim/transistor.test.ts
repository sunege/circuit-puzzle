import { describe, expect, it } from 'vitest';
import { DeviceBank, npnModel } from './devices';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

/** 時刻 [t0, t1] の node の電圧の最大・最小 */
function range(r: SimResult, node: number, t0: number, t1 = Infinity): { max: number; min: number } {
  let max = -Infinity;
  let min = Infinity;
  for (let n = 0; n < r.times.length; n++) {
    const t = r.times[n];
    if (t < t0 - 1e-9 || t > t1 + 1e-9) continue;
    max = Math.max(max, r.voltages[node][n]);
    min = Math.min(min, r.voltages[node][n]);
  }
  return { max, min };
}

/** 時刻 t0 以降に level を下から上へ横切った時刻(直線補間) */
function risingCrossings(r: SimResult, node: number, level: number, t0: number): number[] {
  const v = r.voltages[node];
  const out: number[] = [];
  for (let n = 1; n < r.times.length; n++) {
    if (r.times[n - 1] < t0) continue;
    if (v[n - 1] < level && v[n] >= level) {
      const f = (level - v[n - 1]) / (v[n] - v[n - 1]);
      out.push(r.times[n - 1] + f * (r.times[n] - r.times[n - 1]));
    }
  }
  return out;
}

const last = (a: Float64Array): number => a[a.length - 1];
const R = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
const C = (id: string, a: number, b: number, farads: number): ElementSpec => ({ kind: 'capacitor', id, a, b, farads });
const Q = (id: string, base: number, collector: number, emitter: number): ElementSpec => ({
  kind: 'npn',
  id,
  base,
  collector,
  emitter,
});
const vcc: ElementSpec = { kind: 'battery', id: 'Vcc', pos: 1, neg: 0, volts: 9 };

describe('トランジスタ(NPN)のスイッチ', () => {
  /** 節点 1 = 9 V、2 = ベース側の電源、3 = ベース、4 = コレクタ */
  const circuit = (baseVolts: number): Netlist => ({
    nodeCount: 5,
    elements: [
      vcc,
      { kind: 'battery', id: 'Vb', pos: 2, neg: 0, volts: baseVolts },
      R('Rb', 2, 3, 10_000),
      R('Rc', 1, 4, 1000),
      Q('Q', 3, 4, 0),
    ],
  });

  it('ベースに 10 kΩ 経由で 5 V を入れるとコレクタは約 0.2 V(飽和)', () => {
    const r = simulate(circuit(5), { duration: 0.01 });
    expect(last(r.voltages[4])).toBeCloseTo(0.2, 1);
    // 飽和: I_C = (v_CE − 0.2)/1、I_B = (v_BE − 0.7)/10
    const ic = last(r.currents['Q:c']);
    const ib = last(r.currents['Q:b']);
    expect(ic).toBeCloseTo((9 - last(r.voltages[4])) / 1000.1, 5);
    expect(ib).toBeCloseTo((5 - last(r.voltages[3])) / 10_000.1, 6);
    expect(ic).toBeLessThan(100 * ib);
    expect(r.warnings).toEqual([]);
  });

  it('ベースが 0 V ならコレクタは 9 V(遮断)', () => {
    const r = simulate(circuit(0), { duration: 0.01 });
    expect(last(r.voltages[4])).toBeCloseTo(9, 2);
    expect(last(r.currents['Q:c'])).toBe(0);
    expect(last(r.currents['Q:b'])).toBe(0);
  });

  it('能動では I_C = β·I_B(β = 100)', () => {
    // ベース 1 V・100 kΩ: I_B ≈ 3 µA、I_C ≈ 0.3 mA でコレクタ 1 kΩ の降下は 0.3 V
    const r = simulate(circuit(1), { duration: 0.01 });
    const ib = last(r.currents['Q:b']);
    expect(ib).toBeGreaterThan(0);
    expect(last(r.currents['Q:c'])).toBeCloseTo(100 * ib, 8);
    expect(last(r.voltages[4])).toBeGreaterThan(0.2);
  });
});

describe('エミッタ接地増幅', () => {
  // 節点 1 = 9 V、2 = 信号源、3 = ベース、4 = コレクタ、5 = エミッタ、6 = OUT
  const netlist: Netlist = {
    nodeCount: 7,
    elements: [
      vcc,
      { kind: 'acSource', id: 'Sig', pos: 2, neg: 0, amplitude: 0.2, hz: 10 },
      C('C1', 2, 3, 1e-5),
      R('R1', 1, 3, 47_000),
      R('R2', 3, 0, 10_000),
      R('Rc', 1, 4, 4700),
      R('Re', 5, 0, 1000),
      Q('Q', 3, 4, 5),
      C('C2', 4, 6, 1e-5),
      R('RL', 6, 0, 10_000),
    ],
  };

  it('OUT は約 ±0.62 V(利得約 3.1)、コレクタの中心は約 5.2 V', () => {
    const r = simulate(netlist, { duration: 1 });
    const out = range(r, 6, 0.5, 1);
    expect(out.max).toBeCloseTo(0.62, 1);
    expect(out.min).toBeCloseTo(-0.62, 1);
    const col = range(r, 4, 0.5, 1);
    // 試作の値: コレクタは 4.6〜5.85 V で振れる
    expect(col.min).toBeCloseTo(4.6, 1);
    expect(col.max).toBeCloseTo(5.85, 1);
    expect((col.max + col.min) / 2).toBeCloseTo(5.2, 1);
    expect(r.warnings).toEqual([]);
  });
});

describe('無安定マルチバイブレータ', () => {
  // 節点 1 = 9 V、2 = Q1 のベース、3 = Q1 のコレクタ、4 = Q2 のベース、5 = Q2 のコレクタ
  const netlist: Netlist = {
    nodeCount: 6,
    elements: [
      vcc,
      R('Rc1', 1, 3, 1000),
      R('Rc2', 1, 5, 1000),
      R('Rb1', 1, 2, 47_000),
      R('Rb2', 1, 4, 47_000),
      C('C1', 3, 4, 1e-5),
      C('C2', 5, 2, 1e-5),
      Q('Q1', 2, 3, 0),
      Q('Q2', 4, 5, 0),
    ],
  };

  const period = (r: SimResult): number => {
    const xs = risingCrossings(r, 5, 4.5, 1);
    expect(xs.length).toBeGreaterThanOrEqual(2);
    return (xs[xs.length - 1] - xs[0]) / (xs.length - 1);
  };

  it('対称なまま 0 V から発振し、Q2 のコレクタが 0.2〜9.0 V・周期 0.68 s 前後', () => {
    const coarse = simulate(netlist, { duration: 3, dt: 1e-3 });
    const fine = simulate(netlist, { duration: 3, dt: 1e-4 });
    for (const r of [coarse, fine]) {
      expect(r.warnings).toEqual([]);
      const q2 = range(r, 5, 1, 3);
      expect(q2.min).toBeCloseTo(0.2, 1);
      expect(q2.max).toBeCloseTo(9.0, 1);
      expect(period(r)).toBeCloseTo(0.68, 1);
    }
    const p1 = period(coarse);
    const p2 = period(fine);
    expect(Math.abs(p1 - p2) / p2).toBeLessThan(0.02);
  });
});

describe('npnModel の切り替え', () => {
  const el = { kind: 'npn', id: 'Q', base: 1, collector: 2, emitter: 0 } as const;
  const at = (vb: number, vc: number) => (node: number): number => [0, vb, vc][node];

  it('遮断: v_BE > 0.7 で能動', () => {
    expect(npnModel.next(el, 'cutoff', at(0.71, 5), ['cutoff'])).toBe('active');
    expect(npnModel.next(el, 'cutoff', at(0.69, 5), ['cutoff'])).toBe('cutoff');
  });

  it('遮断で v_BE = 0.8 V: 能動を 2 回通っていたら飽和へ移る', () => {
    expect(npnModel.next(el, 'cutoff', at(0.8, 5), ['cutoff', 'active', 'cutoff'])).toBe('active');
    expect(npnModel.next(el, 'cutoff', at(0.8, 5), ['cutoff', 'active', 'cutoff', 'active', 'cutoff'])).toBe('saturation');
  });

  it('能動: I_B < 0 で遮断、v_CE < 0.2 で飽和', () => {
    expect(npnModel.next(el, 'active', at(0.69, 5), ['active'])).toBe('cutoff');
    expect(npnModel.next(el, 'active', at(0.8, 0.1), ['active'])).toBe('saturation');
    expect(npnModel.next(el, 'active', at(0.8, 5), ['active'])).toBe('active');
  });

  it('飽和: I_B < 0 で遮断、I_C > β·I_B で能動', () => {
    expect(npnModel.next(el, 'saturation', at(0.69, 0.1), ['saturation'])).toBe('cutoff');
    // I_B = 0.01 mA → β·I_B = 1 mA。I_C = (0.3 − 0.2)/1 = 100 mA > 1 mA
    expect(npnModel.next(el, 'saturation', at(0.7001, 0.3), ['saturation'])).toBe('active');
    expect(npnModel.next(el, 'saturation', at(0.8, 0.21), ['saturation'])).toBe('saturation');
  });

  it('1 回の反復で切り替えるのは 1 個だけで、遮断への切り替えを先にする', () => {
    const els: ElementSpec[] = [Q('Q1', 1, 2, 0), Q('Q2', 3, 4, 0)];
    const bank = new DeviceBank(els);
    // 2 個とも遮断から能動へ移りたい: 並び順で最初の 1 個だけ
    expect(bank.propose((n) => [0, 0.8, 5, 0.8, 5][n])).toEqual([{ index: 0, to: 'active' }]);
    bank.apply([
      { index: 0, to: 'active' },
      { index: 1, to: 'active' },
    ]);
    // Q1 は飽和へ、Q2 は遮断へ移りたい: 遮断を先にする
    expect(bank.propose((n) => [0, 0.8, 0.1, 0.6, 5][n])).toEqual([{ index: 1, to: 'cutoff' }]);
  });

  it('電流のキーは <id>:c と <id>:b', () => {
    const bank = new DeviceBank([Q('Q1', 1, 2, 0)]);
    expect(bank.currentIds()).toEqual(['Q1:c', 'Q1:b']);
  });
});
