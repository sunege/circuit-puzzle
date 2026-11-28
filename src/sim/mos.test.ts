import { describe, expect, it } from 'vitest';
import { DeviceBank, MODELS } from './devices';
import { mosModel } from './mos';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

const FET = (kind: 'nmos' | 'pmos', id: string, gate: number, drain: number, source: number): ElementSpec => ({
  kind,
  id,
  gate,
  drain,
  source,
});

/** 時刻 t に最も近いステップの添字 */
const at = (r: SimResult, t: number): number => {
  let best = 0;
  r.times.forEach((x, n) => {
    if (Math.abs(x - t) < Math.abs(r.times[best] - t)) best = n;
  });
  return best;
};

/** 0/5 V の方形波(A 0.5 Hz・B 1 Hz)。t = 0.25・0.75・1.25・1.75 s で AB = 11・10・01・00 */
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
const TIMES = [0.25, 0.75, 1.25, 1.75];

/** 出力の節点の、4 つの時刻での電圧 */
function outputs(netlist: Netlist, out: number): { volts: number[]; warnings: string[] } {
  const r = simulate(netlist, { duration: 2 });
  return { volts: TIMES.map((t) => r.voltages[out][at(r, t)]), warnings: r.warnings };
}

function expectLevels(actual: number[], expected: number[]): void {
  actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThanOrEqual(0.01));
}

describe('mosModel', () => {
  it('nmos と pmos は同じオブジェクト(flip: one をまとめて 1 個にする)', () => {
    expect(MODELS.nmos).toBe(mosModel);
    expect(MODELS.pmos).toBe(mosModel);
    expect(mosModel.flip).toBe('one');
    expect(mosModel.priority?.('sat', 'off')).toBe(0);
    expect(mosModel.priority?.('off', 'lin')).toBe(1);
  });

  it('切り替えの規則(N)', () => {
    const el = FET('nmos', 'M', 1, 2, 0) as Extract<ElementSpec, { kind: 'nmos' }>;
    const volt = (g: number, d: number) => (node: number) => (node === 1 ? g : node === 2 ? d : 0);
    expect(mosModel.next(el, 'off', volt(2, 5), [])).toBe('off'); // v_ov = 0
    expect(mosModel.next(el, 'off', volt(5, 5), [])).toBe('sat'); // v_DS 5 > v_ov 3
    expect(mosModel.next(el, 'off', volt(5, 1), [])).toBe('lin');
    expect(mosModel.next(el, 'sat', volt(5, 2), [])).toBe('lin');
    expect(mosModel.next(el, 'lin', volt(5, 4), [])).toBe('sat');
    expect(mosModel.next(el, 'lin', volt(1, 0), [])).toBe('off');
  });

  it('切り替えの規則(P は向きが逆)', () => {
    // ソース = 節点 3(5 V)、ゲート 1、ドレイン 2
    const el = FET('pmos', 'M', 1, 2, 3) as Extract<ElementSpec, { kind: 'pmos' }>;
    const volt = (g: number, d: number) => (node: number) => (node === 1 ? g : node === 2 ? d : node === 3 ? 5 : 0);
    expect(mosModel.next(el, 'off', volt(5, 0), [])).toBe('off');
    expect(mosModel.next(el, 'off', volt(0, 0), [])).toBe('sat'); // v_SD 5 > v_ov 3
    expect(mosModel.next(el, 'off', volt(0, 4), [])).toBe('lin');
  });

  it('ドレインへ流れ込む電流を <id>:d に記録する(P の導通中は負)', () => {
    const bank = new DeviceBank([FET('nmos', 'N', 1, 2, 0), FET('pmos', 'P', 1, 2, 3)]);
    expect(bank.currentIds()).toEqual(['N:d', 'P:d']);
    const el = FET('pmos', 'P', 1, 2, 3) as Extract<ElementSpec, { kind: 'pmos' }>;
    const v = (node: number) => (node === 1 ? 0 : node === 2 ? 1 : node === 3 ? 5 : 0);
    expect(mosModel.terminalCurrents?.of(el, 'sat', v)[0]).toBeCloseTo(-3);
    expect(mosModel.terminalCurrents?.of(el, 'lin', v)[0]).toBeCloseTo(-4);
    expect(mosModel.terminalCurrents?.of(el, 'off', v)[0]).toBe(0);
  });
});

describe('N の下側のスイッチ', () => {
  // 1 = 9 V、2 = LED のアノード、3 = ドレイン、4 = ゲート(方形波 0/5 V・1 Hz)
  const netlist: Netlist = {
    nodeCount: 5,
    elements: [
      { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 9 },
      { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 330 },
      { kind: 'led', id: 'D', anode: 2, cathode: 3 },
      FET('nmos', 'M', 4, 3, 0),
      square('In', 4, 1),
    ],
  };

  it('入力が高い t = 0.25 s でドレイン 0.021 V・LED 20.52 mA、低いと消える', () => {
    const r = simulate(netlist, { duration: 1 });
    const n = at(r, 0.25);
    expect(r.voltages[3][n]).toBeCloseTo(0.021, 3);
    expect(Math.abs(r.currents.D[n] / 0.02052 - 1)).toBeLessThan(0.01);
    expect(r.currents['M:d'][n]).toBeCloseTo(r.currents.D[n], 9);
    expect(r.currents.D[at(r, 0.75)]).toBeCloseTo(0, 6);
    expect(r.warnings).toEqual([]);
  });
});

describe('CMOS の論理回路(5 V)', () => {
  it('NOT: 0.00・0.00・5.00・5.00 V', () => {
    // 1 = 5 V、2 = A、3 = 出力
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
        square('A', 2, 0.5),
        FET('pmos', 'P', 2, 3, 1),
        FET('nmos', 'N', 2, 3, 0),
      ],
    };
    const { volts, warnings } = outputs(netlist, 3);
    expectLevels(volts, [0, 0, 5, 5]);
    expect(warnings).toEqual([]);
  });

  it('NAND(P 2 個を並列、N 2 個を直列): 0.00・5.00・5.00・5.00 V', () => {
    // 1 = 5 V、2 = A、3 = B、4 = 出力、5 = N の間
    const netlist: Netlist = {
      nodeCount: 6,
      elements: [
        { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
        square('A', 2, 0.5),
        square('B', 3, 1),
        FET('pmos', 'PA', 2, 4, 1),
        FET('pmos', 'PB', 3, 4, 1),
        FET('nmos', 'NA', 2, 4, 5),
        FET('nmos', 'NB', 3, 5, 0),
      ],
    };
    const { volts, warnings } = outputs(netlist, 4);
    expectLevels(volts, [0, 5, 5, 5]);
    expect(warnings).toEqual([]);
  });

  it('NOR(P 2 個を直列、N 2 個を並列): 0.00・0.00・0.00・5.00 V', () => {
    // 1 = 5 V、2 = A、3 = B、4 = 出力、5 = P の間
    const netlist: Netlist = {
      nodeCount: 6,
      elements: [
        { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
        square('A', 2, 0.5),
        square('B', 3, 1),
        FET('pmos', 'PA', 2, 5, 1),
        FET('pmos', 'PB', 3, 4, 5),
        FET('nmos', 'NA', 2, 4, 0),
        FET('nmos', 'NB', 3, 4, 0),
      ],
    };
    const { volts, warnings } = outputs(netlist, 4);
    expectLevels(volts, [0, 0, 0, 5]);
    expect(warnings).toEqual([]);
  });
});
