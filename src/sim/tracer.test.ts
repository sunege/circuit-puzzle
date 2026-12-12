import { describe, expect, it } from 'vitest';
import { createStepper } from './stepper';
import { TRACER_STEP_AMPS, tracerCurves } from './tracer';
import type { TracerSpec } from './tracer';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

const DT = 2e-4;
const T = 2;

const tracer = (mode: 'two' | 'npn', ohms: number): TracerSpec => ({ kind: 'tracer', id: 'tr', plus: 1, step: 2, mode, ohms, durationS: T });

/** トレーサーの + (節点 1)にテスト素子をつなぐ。素子のもう片方は GND */
const run = (mode: 'two' | 'npn', ohms: number, ...parts: ElementSpec[]): { sim: SimResult; spec: TracerSpec } => {
  const spec = tracer(mode, ohms);
  const netlist: Netlist = { nodeCount: 3, elements: [spec, ...parts] };
  return { sim: simulate(netlist, { duration: T, dt: DT }), spec };
};

/** 時刻 t のステップの (v, i) */
const at = (sim: SimResult, t: number): { v: number; i: number } => {
  const n = Math.round(t / DT);
  return { v: sim.voltages[1][n], i: sim.currents['tr:i'][n] };
};

const diode: ElementSpec = { kind: 'diode', id: 'd', anode: 1, cathode: 0 };
const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);

describe('two(2 端子)', () => {
  it('ダイオード: 順方向のピークと逆方向', () => {
    const { sim } = run('two', 1000, diode);
    const p = at(sim, 0.5);
    expect(p.v).toBeCloseTo(0.79208, 3);
    expect(p.i).toBeCloseTo(9.2079e-3, 6);
    const q = at(sim, 1.5);
    expect(q.v).toBeCloseTo(-10, 3);
    expect(Math.abs(q.i)).toBeLessThan(1e-6);
  });

  it('LED', () => {
    const { sim } = run('two', 1000, { kind: 'led', id: 'd', anode: 1, cathode: 0 });
    const p = at(sim, 0.5);
    expect(p.v).toBeCloseTo(2.07921, 3);
    expect(p.i).toBeCloseTo(7.9208e-3, 6);
  });

  it('ツェナー 5.1 V: 逆向きのピーク', () => {
    const { sim } = run('two', 1000, { kind: 'zener', id: 'd', anode: 1, cathode: 0, vz: 5.1 });
    const q = at(sim, 1.5);
    expect(q.v).toBeCloseTo(-5.10978, 3);
    expect(q.i).toBeCloseTo(-4.8902e-3, 6);
  });

  it('抵抗 2.2 kΩ: まっすぐ', () => {
    const { sim } = run('two', 1000, { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 2200 });
    const p = at(sim, 0.5);
    expect(rel(p.v, 6.875)).toBeLessThan(1e-3);
    expect(rel(p.i, 3.125e-3)).toBeLessThan(1e-3);
  });

  it('内部抵抗 100 Ω のダイオード', () => {
    const { sim } = run('two', 100, diode);
    expect(rel(at(sim, 0.5).i, 84.545e-3)).toBeLessThan(1e-3);
  });

  it('tracerCurves は 1 本で、点の数 = ステップの数', () => {
    const { sim, spec } = run('two', 1000, diode);
    const curves = tracerCurves(sim, spec);
    expect(curves).toHaveLength(1);
    expect(curves[0].baseAmps).toBeNull();
    expect(curves[0].v.length).toBe(sim.times.length);
    expect(curves[0].i.length).toBe(sim.times.length);
  });

  it('三角波の形(0・+10・0・−10・0)と、B は 0 A', () => {
    const el = tracer('two', 1000);
    const sim = simulate({ nodeCount: 3, elements: [el, { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1e9 }] }, { duration: T, dt: DT });
    const vAt = (t: number): number => sim.voltages[1][Math.round(t / DT)];
    expect(vAt(0)).toBeCloseTo(0, 6);
    expect(vAt(0.5)).toBeCloseTo(10, 4);
    expect(vAt(1)).toBeCloseTo(0, 4);
    expect(vAt(1.5)).toBeCloseTo(-10, 4);
    expect(vAt(2)).toBeCloseTo(0, 4);
    expect(sim.voltages[2][Math.round(0.7 / DT)]).toBeCloseTo(0, 9);
  });
});

describe('npn(トランジスタ)', () => {
  const npn: ElementSpec = { kind: 'npn', id: 'q', base: 2, collector: 1, emitter: 0 };

  it('1 kΩ: 5 本の線、ベース 10〜50 µA、コレクタ電流 1〜5 mA', () => {
    const { sim, spec } = run('npn', 1000, npn);
    const curves = tracerCurves(sim, spec);
    expect(curves).toHaveLength(5);
    curves.forEach((c, k) => {
      expect(c.baseAmps).toBeCloseTo((k + 1) * TRACER_STEP_AMPS, 12);
      let top = 0;
      for (let n = 1; n < c.v.length; n++) if (c.v[n] > c.v[top]) top = n;
      expect(rel(c.i[top], (k + 1) * 1e-3)).toBeLessThan(2e-3);
      expect(Math.abs(c.v[top] - (10 - (k + 1)))).toBeLessThan(0.02);
    });
  });

  it('100 Ω: いちばん大きい v は 9.9〜9.5 V', () => {
    const { sim, spec } = run('npn', 100, npn);
    tracerCurves(sim, spec).forEach((c, k) => {
      expect(Math.abs(Math.max(...c.v) - (9.9 - 0.1 * k))).toBeLessThan(0.02);
    });
  });

  it('区間の境目のステップは次の区間に入る', () => {
    const { sim, spec } = run('npn', 1000, npn);
    const curves = tracerCurves(sim, spec);
    const total = curves.reduce((s, c) => s + c.v.length, 0);
    expect(total).toBe(sim.times.length);
    expect(curves[0].v.length).toBe(2000); // t = 0 … 0.3998(0.4 は次の区間)
    expect(curves[4].v.length).toBe(2001); // t = 1.6 … 2.0(終わりの端を含む)
  });
});

describe('createStepper', () => {
  it('update で mode・ohms を差し替えられる(形は同じ)', () => {
    const a: Netlist = { nodeCount: 3, elements: [tracer('two', 1000), diode] };
    const st = createStepper(a, { dt: DT });
    st.step();
    expect(st.update({ nodeCount: 3, elements: [tracer('npn', 100), diode] })).toBe(true);
    expect(st.currentIds).toContain('tr:i');
  });

  it('ショートの判定には入らない', () => {
    const { sim } = run('two', 100, { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1e-3 });
    expect(sim.short).toBeNull();
  });
});
