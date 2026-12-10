import { describe, expect, it } from 'vitest';
import { DeviceBank } from './devices';
import { pnpModel } from './pnp';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

const R = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
const P = (id: string, base: number, collector: number, emitter: number): ElementSpec => ({
  kind: 'pnp',
  id,
  base,
  collector,
  emitter,
});
const N = (id: string, base: number, collector: number, emitter: number): ElementSpec => ({
  kind: 'npn',
  id,
  base,
  collector,
  emitter,
});

/** 時刻 t に最も近いステップの添字 */
const at = (r: SimResult, t: number): number => {
  let best = 0;
  r.times.forEach((x, n) => {
    if (Math.abs(x - t) < Math.abs(r.times[best] - t)) best = n;
  });
  return best;
};
const minMax = (a: Float64Array): { min: number; max: number } => ({ min: Math.min(...a), max: Math.max(...a) });

describe('PNP の上側のスイッチ', () => {
  // 1 = 5 V(エミッタ)、2 = 入力(方形波 0/5 V)、3 = ベース、4 = コレクタ
  const netlist: Netlist = {
    nodeCount: 5,
    elements: [
      { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
      { kind: 'acSource', id: 'In', pos: 2, neg: 0, amplitude: 2.5, offset: 2.5, hz: 1, wave: 'square' },
      R('Rb', 2, 3, 10_000),
      P('Q', 3, 4, 1),
      R('Rc', 4, 0, 1000),
    ],
  };

  it('入力が高いとコレクタ 0 V、低いと 4.795 V', () => {
    const r = simulate(netlist, { duration: 1 });
    expect(r.voltages[4][at(r, 0.25)]).toBeCloseTo(0, 2);
    expect(Math.abs(r.voltages[4][at(r, 0.75)] - 4.795)).toBeLessThan(0.01);
    expect(r.warnings).toEqual([]);
  });
});

describe('PNP のエミッタフォロワ', () => {
  // 1 = 9 V、2 = ベース(2.5 ± 1 V)、3 = エミッタ。コレクタ = GND
  const netlist: Netlist = {
    nodeCount: 4,
    elements: [
      { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 9 },
      { kind: 'acSource', id: 'In', pos: 2, neg: 0, amplitude: 1, offset: 2.5, hz: 2 },
      P('Q', 2, 0, 3),
      R('Re', 3, 1, 1000),
    ],
  };

  it('エミッタは 2.201〜4.200 V、能動で <id>:c は負', () => {
    const r = simulate(netlist, { duration: 1 });
    const e = minMax(r.voltages[3]);
    expect(Math.abs(e.min - 2.201)).toBeLessThan(0.01);
    expect(Math.abs(e.max - 4.2)).toBeLessThan(0.01);
    expect(r.warnings).toEqual([]);
    const n = at(r, 0.125);
    const ic = r.currents['Q:c'][n];
    const ib = r.currents['Q:b'][n];
    expect(ib).toBeLessThan(0);
    expect(ic).toBeLessThan(0);
    expect(ic).toBeCloseTo(100 * ib, 8);
  });
});

describe('プッシュプル(バイアスなし)', () => {
  // 1 = +9 V、2 = −9 V、3 = 入力(±3 V)、4 = 出力(両方のエミッタ)
  const netlist: Netlist = {
    nodeCount: 5,
    elements: [
      { kind: 'battery', id: 'Vp', pos: 1, neg: 0, volts: 9 },
      { kind: 'battery', id: 'Vn', pos: 0, neg: 2, volts: 9 },
      { kind: 'acSource', id: 'In', pos: 3, neg: 0, amplitude: 3, hz: 2 },
      N('Qn', 3, 1, 4),
      P('Qp', 3, 2, 4),
      R('RL', 4, 0, 100),
    ],
  };

  it('出力は ±2.298 V、入力 0.5 V の瞬間は 0 V', () => {
    const r = simulate(netlist, { duration: 1 });
    const out = minMax(r.voltages[4]);
    expect(Math.abs(out.max - 2.298)).toBeLessThan(0.01);
    expect(Math.abs(out.min + 2.298)).toBeLessThan(0.01);
    expect(r.warnings).toEqual([]);
    // 3·sin(4πt) = 0.5 の最初の時刻
    const t = Math.asin(0.5 / 3) / (4 * Math.PI);
    expect(r.voltages[4][at(r, t)]).toBeCloseTo(0, 2);
  });
});

describe('pnpModel の切り替え', () => {
  // 節点 1 = ベース、2 = コレクタ、3 = エミッタ(5 V)
  const el = { kind: 'pnp', id: 'Q', base: 1, collector: 2, emitter: 3 } as const;
  const v = (vb: number, vc: number) => (node: number): number => [0, vb, vc, 5][node];

  it('遮断: v_EB > 0.7 で能動', () => {
    expect(pnpModel.next(el, 'cutoff', v(4.29, 0), ['cutoff'])).toBe('active');
    expect(pnpModel.next(el, 'cutoff', v(4.31, 0), ['cutoff'])).toBe('cutoff');
  });

  it('能動: I_B < 0 で遮断、v_EC < 0.2 で飽和', () => {
    expect(pnpModel.next(el, 'active', v(4.31, 0), ['active'])).toBe('cutoff');
    expect(pnpModel.next(el, 'active', v(4.2, 4.9), ['active'])).toBe('saturation');
    expect(pnpModel.next(el, 'active', v(4.2, 0), ['active'])).toBe('active');
  });

  it('遮断で v_EB = 0.8 V: 能動を 2 回通っていたら飽和へ移る', () => {
    expect(pnpModel.next(el, 'cutoff', v(4.2, 0), ['cutoff', 'active', 'cutoff'])).toBe('active');
    expect(pnpModel.next(el, 'cutoff', v(4.2, 0), ['cutoff', 'active', 'cutoff', 'active', 'cutoff'])).toBe('saturation');
  });

  it('飽和: I_B < 0 で遮断、I_C > β·I_B で能動', () => {
    expect(pnpModel.next(el, 'saturation', v(4.31, 4.9), ['saturation'])).toBe('cutoff');
    expect(pnpModel.next(el, 'saturation', v(4.2999, 4.7), ['saturation'])).toBe('active');
    expect(pnpModel.next(el, 'saturation', v(4.2, 4.79), ['saturation'])).toBe('saturation');
  });

  it('NPN と同じ組で 1 個ずつ切り替え、遮断を先にする', () => {
    const bank = new DeviceBank([P('P1', 1, 0, 2), P('P2', 3, 0, 2), N('N1', 4, 2, 0)]);
    // 3 個とも能動へ移りたい: NPN と PNP を合わせて 1 個だけ(同じ優先度なら並び順で P1)
    expect(bank.propose((n) => [0, 4, 5, 4, 0.8][n])).toEqual([{ index: 0, to: 'active' }]);
    bank.apply([
      { index: 0, to: 'active' },
      { index: 1, to: 'active' },
    ]);
    // P1 は能動のまま、P2 は遮断へ(v_EB = 0.5 V)
    expect(bank.propose((n) => [0, 4, 5, 4.5, 0][n])).toEqual([{ index: 1, to: 'cutoff' }]);
  });

  it('電流のキーは <id>:c と <id>:b、遮断では 0', () => {
    const bank = new DeviceBank([P('Q1', 1, 2, 3)]);
    expect(bank.currentIds()).toEqual(['Q1:c', 'Q1:b']);
    expect(bank.currents(() => 0)).toEqual([
      ['Q1:c', 0],
      ['Q1:b', 0],
    ]);
  });
});
