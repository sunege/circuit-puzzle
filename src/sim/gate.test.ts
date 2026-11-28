import { describe, expect, it } from 'vitest';
import { MODELS } from './devices';
import { gateLogic, gateModel } from './gate';
import { simulate } from './transient';
import type { ElementSpec, GateOp, Netlist, SimResult } from './types';

const GATE = (op: GateOp, id: string, inputs: number[], out: number): ElementSpec => ({ kind: 'gate', id, op, inputs, out });

/** 時刻 t に最も近いステップの添字 */
const at = (r: SimResult, t: number): number => {
  let best = 0;
  r.times.forEach((x, n) => {
    if (Math.abs(x - t) < Math.abs(r.times[best] - t)) best = n;
  });
  return best;
};

/** 0/5 V の方形波(t = 0 で 5 V) */
const square = (id: string, pos: number, hz: number): ElementSpec => ({
  kind: 'acSource',
  id,
  pos,
  neg: 0,
  amplitude: 2.5,
  offset: 2.5,
  hz,
  wave: 'square',
});
/** A 0.5 Hz・B 1 Hz のとき AB = 11・10・01・00 */
const TIMES = [0.25, 0.75, 1.25, 1.75];

function voltsAt(r: SimResult, node: number, times: number[]): number[] {
  return times.map((t) => r.voltages[node][at(r, t)]);
}

function expectLevels(actual: number[], expected: number[]): void {
  actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThanOrEqual(0.01));
}

/** A = 節点 1、B = 節点 2 */
function twoInputs(extra: ElementSpec[], nodeCount: number): Netlist {
  return { nodeCount, elements: [square('A', 1, 0.5), square('B', 2, 1), ...extra] };
}

describe('gateModel', () => {
  it('モデルの表と論理', () => {
    expect(MODELS.gate).toBe(gateModel);
    expect(gateModel.flip).toBe('one');
    expect(gateModel.initial).toBe('low');
    expect([gateLogic('nand', [true, true]), gateLogic('nand', [true, false]), gateLogic('nand', [false, false])]).toEqual([
      false,
      true,
      true,
    ]);
    expect([gateLogic('xor', [true, true]), gateLogic('xor', [true, false]), gateLogic('xor', [false, false])]).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('NAND 1 個: 0・5・5・5 V、入力に電流は流れず出力の電流を記録する', () => {
    const r = simulate(twoInputs([GATE('nand', 'G', [1, 2], 3), { kind: 'resistor', id: 'R', a: 3, b: 0, ohms: 1000 }], 4), {
      duration: 2,
    });
    const v = voltsAt(r, 3, TIMES);
    expectLevels(v, [0, 5, 5, 5].map((x) => (x * 1000) / 1010));
    expect(r.warnings).toEqual([]);
    // 入力の電源は何も負わない(信号源の電流 0)
    expect(Math.abs(r.currents.A[at(r, 0.25)])).toBeLessThan(1e-9);
    expect(r.currents['G:out'][at(r, 0.75)]).toBeCloseTo(5 / 1010, 6);
  });

  it('XOR 1 個: 0・5・5・0 V', () => {
    const r = simulate(twoInputs([GATE('xor', 'G', [1, 2], 3)], 4), { duration: 2 });
    expectLevels(voltsAt(r, 3, TIMES), [0, 5, 5, 0]);
    expect(r.warnings).toEqual([]);
  });

  it('つないでいない入力は 0(NAND は 5 V)', () => {
    const r = simulate({ nodeCount: 3, elements: [GATE('nand', 'G', [1, 1], 2)] }, { duration: 0.01 });
    expect(r.voltages[2][5]).toBeCloseTo(5, 6);
  });

  it('NAND 4 個の XOR: 0・5・5・0 V', () => {
    // m = 3、x = 4、y = 5、OUT = 6
    const r = simulate(
      twoInputs(
        [GATE('nand', 'm', [1, 2], 3), GATE('nand', 'x', [1, 3], 4), GATE('nand', 'y', [2, 3], 5), GATE('nand', 'o', [4, 5], 6)],
        7,
      ),
      { duration: 2 },
    );
    expectLevels(voltsAt(r, 6, TIMES), [0, 5, 5, 0]);
    expect(r.warnings).toEqual([]);
  });

  describe('NAND 2 個の SR ラッチ', () => {
    // 1 = 5 V、2 = S̄、3 = R̄、4 = Q、5 = Q̄
    const elements: ElementSpec[] = [
      { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
      { kind: 'resistor', id: 'Rs', a: 1, b: 2, ohms: 10_000 },
      { kind: 'resistor', id: 'Rr', a: 1, b: 3, ohms: 10_000 },
      { kind: 'switch', id: 'Ss', a: 2, b: 0, events: [{ t: 0.3, closed: true }, { t: 0.6, closed: false }] },
      { kind: 'switch', id: 'Sr', a: 3, b: 0, events: [{ t: 1.3, closed: true }, { t: 1.6, closed: false }] },
      GATE('nand', 'Gq', [2, 5], 4),
      GATE('nand', 'Gqb', [3, 4], 5),
    ];
    const T = [0.45, 0.95, 1.45, 1.95];

    it('S̄ で Q = 5 V、R̄ で Q = 0 V を保つ。警告なし', () => {
      const r = simulate({ nodeCount: 6, elements }, { duration: 2 });
      expectLevels(voltsAt(r, 4, T), [5, 5, 0, 0]);
      expectLevels(voltsAt(r, 5, T), [0, 0, 5, 5]);
      expect(r.warnings).toEqual([]);
    });

    it('素子の並びを入れ替えても 0.45 s 以降は同じ', () => {
      const r = simulate({ nodeCount: 6, elements: [...elements].reverse() }, { duration: 2 });
      expectLevels(voltsAt(r, 4, T), [5, 5, 0, 0]);
      expectLevels(voltsAt(r, 5, T), [0, 0, 5, 5]);
      expect(r.warnings).toEqual([]);
    });
  });

  it('全加算器(NAND 9 個)', () => {
    // A 1・B 2・C 3、n1 4・n2 5・n3 6・x1 7・n4 8・n5 9・n6 10・S 11・Cout 12
    const r = simulate(
      {
        nodeCount: 13,
        elements: [
          square('A', 1, 0.5),
          square('B', 2, 1),
          square('C', 3, 2),
          GATE('nand', 'n1', [1, 2], 4),
          GATE('nand', 'n2', [1, 4], 5),
          GATE('nand', 'n3', [2, 4], 6),
          GATE('nand', 'x1', [5, 6], 7),
          GATE('nand', 'n4', [7, 3], 8),
          GATE('nand', 'n5', [7, 8], 9),
          GATE('nand', 'n6', [3, 8], 10),
          GATE('nand', 's', [9, 10], 11),
          GATE('nand', 'co', [8, 4], 12),
        ],
      },
      { duration: 2 },
    );
    const T = Array.from({ length: 8 }, (_, k) => 0.125 + 0.25 * k); // ABC = 111・110・…・000
    expectLevels(voltsAt(r, 11, T), [1, 0, 0, 1, 0, 1, 1, 0].map((b) => b * 5));
    expectLevels(voltsAt(r, 12, T), [1, 1, 1, 0, 1, 0, 0, 0].map((b) => b * 5));
    expect(r.warnings).toEqual([]);
  });

  it('NOT 代わりの NAND 3 個の輪は収束せず警告が出る', () => {
    const r = simulate(
      { nodeCount: 4, elements: [GATE('nand', 'g1', [3, 3], 1), GATE('nand', 'g2', [1, 1], 2), GATE('nand', 'g3', [2, 2], 3)] },
      { duration: 0.1 },
    );
    expect(r.warnings.some((w) => w.startsWith('devices did not converge'))).toBe(true);
  });
});
