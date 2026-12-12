import { describe, expect, it } from 'vitest';
import { penPoint } from './pen';
import { createStepper } from './stepper';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

const DT = 2e-4;
const T = 2;
const STAR: [number, number][] = [
  [0, 5],
  [3, -4],
  [-5, 2],
  [5, 2],
  [-3, -4],
];
const SQUARE: [number, number][] = [
  [-4, -4],
  [4, -4],
  [4, 4],
  [-4, 4],
];

const pen = (loops = 4, points: readonly (readonly [number, number])[] = STAR): ElementSpec => ({ kind: 'pen', id: 'p', x: 1, y: 2, points, loops, durationS: T });
const run = (...parts: ElementSpec[]): SimResult => simulate({ nodeCount: 5, elements: [pen(), ...parts] } satisfies Netlist, { duration: T, dt: DT });
const idx = (t: number): number => Math.round(t / DT);

/** X・Y にそれぞれ R → C → GND(X: 節点 1 → 3、Y: 節点 2 → 4)。C の電圧は 3・4 */
const rc = (farads: number, loops = 4): SimResult =>
  simulate(
    {
      nodeCount: 5,
      elements: [
        pen(loops),
        { kind: 'resistor', id: 'rx', a: 1, b: 3, ohms: 1000 },
        { kind: 'capacitor', id: 'cx', a: 3, b: 0, farads },
        { kind: 'resistor', id: 'ry', a: 2, b: 4, ohms: 1000 },
        { kind: 'capacitor', id: 'cy', a: 4, b: 0, farads },
      ],
    },
    { duration: T, dt: DT },
  );

describe('penPoint', () => {
  const at = (t: number): [number, number] => penPoint(SQUARE, 4, T, t);
  it.each([
    [0, -4, -4],
    [0.0625, 0, -4],
    [0.125, 4, -4],
    [0.25, 4, 4],
    [0.4375, -4, 0],
    [0.5, -4, -4],
    [1.9375, -4, 0],
  ])('四角・4 周: t = %f → (%f, %f)', (t, x, y) => {
    const [px, py] = at(t);
    expect(px).toBeCloseTo(x, 9);
    expect(py).toBeCloseTo(y, 9);
  });
  it('点 0 個は (0, 0)、1 点はその点', () => {
    expect(penPoint([], 4, T, 0.3)).toEqual([0, 0]);
    expect(penPoint([[2, 3]], 4, T, 0.3)).toEqual([2, 3]);
  });
  it('同じ点だけなら L = 0 でその点', () => {
    expect(penPoint([[1, 1], [1, 1]], 4, T, 0.3)).toEqual([1, 1]);
  });
});

describe('ペンの素子', () => {
  it('星・負荷なし: t = 1.625 で (0.7947, −2.3460)、t = 1.5 で (0, 5)', () => {
    const sim = run();
    expect(sim.voltages[1][idx(1.625)]).toBeCloseTo(0.7947, 3);
    expect(sim.voltages[2][idx(1.625)]).toBeCloseTo(-2.346, 3);
    expect(sim.voltages[1][idx(1.5)]).toBeCloseTo(0, 3);
    expect(sim.voltages[2][idx(1.5)]).toBeCloseTo(5, 3);
  });

  it('星・RC 1 kΩ・10 µF', () => {
    const sim = rc(10e-6);
    expect(sim.voltages[3][idx(1.5)]).toBeCloseTo(-0.3097, 2);
    expect(sim.voltages[4][idx(1.5)]).toBeCloseTo(4.0708, 2);
    expect(sim.voltages[3][idx(1.625)]).toBeCloseTo(1.511, 2);
    expect(sim.voltages[4][idx(1.625)]).toBeCloseTo(-2.8403, 2);
    let max = -Infinity;
    for (let n = idx(1.5); n < sim.times.length; n++) max = Math.max(max, sim.voltages[3][n]);
    expect(Math.abs(max - 4.358)).toBeLessThan(0.01);
  });

  it('星・RC 1 kΩ・33 µF', () => {
    const sim = rc(33e-6);
    expect(sim.voltages[3][idx(1.5)]).toBeCloseTo(-0.8424, 2);
    expect(sim.voltages[4][idx(1.5)]).toBeCloseTo(2.1968, 2);
  });

  it('星・RC 1 kΩ・10 µF・8 周', () => {
    const sim = rc(10e-6, 8);
    expect(sim.voltages[3][idx(1.5)]).toBeCloseTo(-0.6016, 2);
    expect(sim.voltages[4][idx(1.5)]).toBeCloseTo(3.1664, 2);
  });

  it('X に 1 kΩ の負荷: X = 起電力 × 1000/1000.1、電流 = X/1000', () => {
    const sim = run({ kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1000 });
    for (const t of [0.3, 1.625, 1.9]) {
      const n = idx(t);
      const [ex] = penPoint(STAR, 4, T, n * DT);
      const x = sim.voltages[1][n];
      expect(Math.abs(x - (ex * 1000) / 1000.1)).toBeLessThan(1e-6 * Math.max(1, Math.abs(ex)));
      expect(Math.abs(sim.currents['p:x'][n] - x / 1000)).toBeLessThan(1e-9);
    }
  });

  it('X を GND に直接つなぐとショート', () => {
    const sim = simulate({ nodeCount: 3, elements: [pen(), { kind: 'resistor', id: 'w', a: 1, b: 0, ohms: 1e-6 }] }, { duration: T, dt: DT });
    expect(sim.short?.elementId).toBe('p');
  });

  it('createStepper でも同じ値になり、update で points・loops を差し替えられる', () => {
    const net: Netlist = { nodeCount: 3, elements: [pen()] };
    const st = createStepper(net, { dt: DT });
    for (let n = 0; n <= idx(1.625); n++) st.step();
    expect(st.voltage(1)).toBeCloseTo(0.7947, 3);
    expect(st.current('p:x')).toBeCloseTo((0.7947 - 0.7947) / 0.1, 3); // 負荷なし: 端子 = 起電力
    expect(st.update({ nodeCount: 3, elements: [pen(2, SQUARE)] })).toBe(true);
    st.step();
    const n = idx(1.625) + 1;
    const [ex] = penPoint(SQUARE, 2, T, n * DT);
    expect(st.voltage(1)).toBeCloseTo(ex, 3);
  });
});
