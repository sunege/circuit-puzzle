import { describe, expect, it } from 'vitest';
import { createStepper } from './stepper';
import { simulate } from './transient';
import type { ElementSpec, Netlist } from './types';

const bat = (id: string, pos: number, volts: number): ElementSpec => ({ kind: 'battery', id, pos, neg: 0, volts });
const res = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
const cap = (id: string, a: number, b: number, farads: number): ElementSpec => ({ kind: 'capacitor', id, a, b, farads });
const ac = (id: string, pos: number, amplitude: number, hz: number): ElementSpec => ({ kind: 'acSource', id, pos, neg: 0, amplitude, hz, wave: 'sine' });

/** 電池 5 V → R → C → 接地(節点 2 がコンデンサの電圧) */
const rc = (ohms: number): Netlist => ({ nodeCount: 3, elements: [bat('B', 1, 5), res('R', 1, 2, ohms), cap('C', 2, 0, 1e-6)] });

/** createStepper を全ステップ進め、simulate の電圧・電流と toBe で同じか調べる */
function expectSameAsSimulate(netlist: Netlist, dt: number, duration: number, thermalNoise?: { seed: number }): void {
  const sim = simulate(netlist, { dt, duration, thermalNoise });
  const st = createStepper(netlist, { dt, thermalNoise });
  const keys = Object.keys(sim.currents);
  expect([...st.currentIds].sort()).toEqual([...keys].sort());
  for (let n = 0; n < sim.times.length; n++) {
    expect(st.n).toBe(n);
    st.step();
    for (let k = 0; k < netlist.nodeCount; k++) expect(st.voltage(k)).toBe(sim.voltages[k][n]);
    for (const id of keys) expect(st.current(id)).toBe(sim.currents[id][n]);
  }
  expect(st.short).toEqual(sim.short);
  expect(st.spark).toEqual(sim.spark);
  expect(st.warnings).toEqual(sim.warnings);
}

describe('createStepper', () => {
  it('RC: 101 ステップの電圧が simulate と同じ', () => {
    const net = rc(1000);
    const sim = simulate(net, { dt: 1e-4, duration: 0.01 });
    const st = createStepper(net, { dt: 1e-4 });
    expect(st.voltage(2)).toBe(0); // step の前は 0
    expect(st.current('B')).toBe(0);
    for (let n = 0; n <= 100; n++) {
      st.step();
      expect(st.voltage(2)).toBe(sim.voltages[2][n]);
    }
    expect(st.n).toBe(101);
    expect(st.current('nothing')).toBe(0);
    expect(st.voltage(0)).toBe(0);
  });

  it('半波整流(ダイオード)・乗算器・遅延・トランス・熱雑音が simulate と同じ', () => {
    expectSameAsSimulate({ nodeCount: 3, elements: [ac('V', 1, 5, 50), { kind: 'diode', id: 'D', anode: 1, cathode: 2 }, res('R', 2, 0, 1000), cap('C', 2, 0, 1e-6)] }, 1e-4, 0.04);
    expectSameAsSimulate(
      { nodeCount: 4, elements: [ac('V1', 1, 5, 100), ac('V2', 2, 4, 130), { kind: 'multiplier', id: 'M', x: 1, y: 2, out: 3 }, res('R', 3, 0, 1000)] },
      1e-4,
      0.02,
    );
    expectSameAsSimulate(
      { nodeCount: 3, elements: [ac('V', 1, 5, 100), res('Rin', 1, 0, 1000), { kind: 'delay', id: 'D', inp: 1, out: 2, seconds: 2e-3 }, res('R', 2, 0, 1000)] },
      1e-4,
      0.02,
    );
    expectSameAsSimulate(
      { nodeCount: 3, elements: [ac('V', 1, 5, 100), { kind: 'transformer', id: 'T', p1: 1, p2: 0, s1: 2, s2: 0, ratio: 2 }, res('R', 2, 0, 1000)] },
      1e-4,
      0.02,
    );
    expectSameAsSimulate({ nodeCount: 3, elements: [bat('B', 1, 5), res('R', 1, 2, 1000), res('R2', 2, 0, 2000)] }, 1e-4, 0.002, { seed: 7 });
  });

  describe('setSwitch', () => {
    const net = (events: { t: number; closed: boolean }[]): Netlist => ({
      nodeCount: 4,
      elements: [bat('B', 1, 5), { kind: 'switch', id: 'S', a: 1, b: 2, events }, res('R', 2, 3, 1000), cap('C', 3, 0, 1e-6)],
    });

    it('10 ステップ目の前に閉じると、9 ステップ目まで電圧 0・10 ステップ目から増える', () => {
      const st = createStepper(net([]), { dt: 1e-4 });
      for (let i = 0; i < 9; i++) {
        st.step();
        expect(st.voltage(3)).toBeCloseTo(0, 4); // 開いたスイッチ(1 GΩ)からの漏れは 1e-5 V 程度
      }
      st.setSwitch('S', true);
      st.step();
      expect(st.voltage(3)).toBeGreaterThan(0.4);
      st.step();
      expect(st.voltage(3)).toBeGreaterThan(0.8);
    });

    it('events が t = 0 で閉じても、setSwitch(false) の後は開いたまま', () => {
      const events = [{ t: 0, closed: true }];
      const control = createStepper(net(events), { dt: 1e-4 });
      const st = createStepper(net(events), { dt: 1e-4 });
      st.setSwitch('S', false);
      for (let i = 0; i < 20; i++) {
        control.step();
        st.step();
      }
      expect(control.voltage(3)).toBeGreaterThan(1);
      expect(st.voltage(3)).toBeCloseTo(0, 4);
      st.setSwitch('S', true); // また閉じれば events に関係なく閉じる
      st.step();
      expect(st.voltage(3)).toBeGreaterThan(0.4);
    });
  });

  describe('update', () => {
    it('抵抗を差し替えると、次の 1 刻みがその抵抗で充電した値になる', () => {
      const st = createStepper(rc(1000), { dt: 1e-4 });
      for (let i = 0; i < 50; i++) st.step();
      const vPrev = st.voltage(2);
      expect(st.update(rc(2000))).toBe(true);
      st.step();
      // 後退オイラー: (C/Δt)(v − v_prev) = (5 − v)/(R + 0.1)(電池の内部抵抗 0.1 Ω)
      const g = 1e-6 / 1e-4;
      const gr = 1 / 2000.1;
      expect(st.voltage(2)).toBeCloseTo((g * vPrev + 5 * gr) / (g + gr), 9);
      expect(st.n).toBe(51);
    });

    it('形が違う netlist(素子を足した)は false で、そのあとも元のまま進む', () => {
      const a = createStepper(rc(1000), { dt: 1e-4 });
      const b = createStepper(rc(1000), { dt: 1e-4 });
      for (let i = 0; i < 20; i++) {
        a.step();
        b.step();
      }
      const bigger = rc(500);
      bigger.elements.push(res('R9', 2, 0, 100));
      expect(a.update(bigger)).toBe(false);
      expect(a.update({ nodeCount: 4, elements: rc(1000).elements })).toBe(false); // 節点の数
      const swapped = rc(1000);
      swapped.elements[1] = res('Rx', 1, 2, 1000);
      expect(a.update(swapped)).toBe(false); // id
      for (let i = 0; i < 10; i++) {
        a.step();
        b.step();
        expect(a.voltage(2)).toBe(b.voltage(2));
      }
    });

    it('同じ値の netlist での update は結果を変えない(状態を持つ素子・トランスも引き継ぐ)', () => {
      const make = (): Netlist => ({
        nodeCount: 4,
        elements: [ac('V', 1, 5, 100), { kind: 'zener', id: 'Z', anode: 0, cathode: 2, vz: 3 }, res('R', 1, 2, 500), { kind: 'transformer', id: 'T', p1: 2, p2: 0, s1: 3, s2: 0, ratio: 2 }, res('RL', 3, 0, 1000)],
      });
      const a = createStepper(make(), { dt: 1e-4 });
      const b = createStepper(make(), { dt: 1e-4 });
      for (let i = 0; i < 300; i++) {
        a.step();
        b.step();
        if (i % 50 === 0) expect(a.update(make())).toBe(true);
        expect(a.voltage(3)).toBe(b.voltage(3));
        expect(a.current('T:p')).toBe(b.current('T:p'));
      }
    });

    it('トランスの巻数比と、ツェナーの降伏電圧を差し替えられる', () => {
      const make = (ratio: number, vz: number): Netlist => ({
        nodeCount: 4,
        elements: [ac('V', 1, 5, 100), { kind: 'zener', id: 'Z', anode: 0, cathode: 2, vz }, res('R', 1, 2, 500), { kind: 'transformer', id: 'T', p1: 2, p2: 0, s1: 3, s2: 0, ratio }, res('RL', 3, 0, 1000)],
      });
      const a = createStepper(make(2, 3), { dt: 1e-4 });
      const b = createStepper(make(2, 3), { dt: 1e-4 });
      for (let i = 0; i < 100; i++) {
        a.step();
        b.step();
      }
      expect(a.update(make(4, 2))).toBe(true);
      for (let i = 0; i < 100; i++) {
        a.step();
        b.step();
      }
      expect(a.voltage(3)).not.toBe(b.voltage(3));
      expect(Math.abs(a.voltage(3))).toBeLessThan(Math.abs(b.voltage(3)) + 1e-9); // 巻数比が大きいほど二次は小さい
    });

    it('遅延の長さを変えた netlist は false', () => {
      const make = (seconds: number): Netlist => ({
        nodeCount: 3,
        elements: [ac('V', 1, 5, 100), res('Rin', 1, 0, 1000), { kind: 'delay', id: 'D', inp: 1, out: 2, seconds }, res('R', 2, 0, 1000)],
      });
      const st = createStepper(make(2e-3), { dt: 1e-4 });
      st.step();
      expect(st.update(make(3e-3))).toBe(false);
      expect(st.update(make(2e-3))).toBe(true);
    });
  });
});
