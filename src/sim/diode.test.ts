import { describe, expect, it } from 'vitest';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

/** result の node の電圧のうち、時刻 [t0, t1] の最大・最小・平均 */
function stats(r: SimResult, node: number, t0: number, t1: number): { max: number; min: number; mean: number } {
  let max = -Infinity;
  let min = Infinity;
  let sum = 0;
  let count = 0;
  for (let n = 0; n < r.times.length; n++) {
    if (r.times[n] < t0 - 1e-9 || r.times[n] > t1 + 1e-9) continue;
    const v = r.voltages[node][n];
    max = Math.max(max, v);
    min = Math.min(min, v);
    sum += v;
    count++;
  }
  return { max, min, mean: sum / count };
}

/** 半波整流: 5 V・10 Hz → D → OUT(節点 2)。OUT–接地に 1 kΩ と、あれば容量 */
function halfWave(capFarads?: number): Netlist {
  const elements: ElementSpec[] = [
    { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 5, hz: 10 },
    { kind: 'diode', id: 'D', anode: 1, cathode: 2 },
    { kind: 'resistor', id: 'R', a: 2, b: 0, ohms: 1000 },
  ];
  if (capFarads !== undefined) elements.push({ kind: 'capacitor', id: 'C', a: 2, b: 0, farads: capFarads });
  return { nodeCount: 3, elements };
}

/** ブリッジ整流: 6.5 V・10 Hz の浮いた電源(節点 1・2)→ OUT(節点 3)。1 kΩ と容量 */
function bridge(capsFarads: number[]): Netlist {
  const elements: ElementSpec[] = [
    { kind: 'acSource', id: 'S', pos: 1, neg: 2, amplitude: 6.5, hz: 10 },
    { kind: 'diode', id: 'D1', anode: 1, cathode: 3 },
    { kind: 'diode', id: 'D2', anode: 2, cathode: 3 },
    { kind: 'diode', id: 'D3', anode: 0, cathode: 1 },
    { kind: 'diode', id: 'D4', anode: 0, cathode: 2 },
    { kind: 'resistor', id: 'R', a: 3, b: 0, ohms: 1000 },
  ];
  capsFarads.forEach((farads, i) => elements.push({ kind: 'capacitor', id: `C${i}`, a: 3, b: 0, farads }));
  return { nodeCount: 4, elements };
}

function expectClean(r: SimResult): void {
  expect(r.warnings).toEqual([]);
  expect(r.short).toBeNull();
}

describe('ダイオード', () => {
  it('半波整流: 最大が (5 − 0.7)·1000/1010.1 ≈ 4.257 V、負にならない', () => {
    const r = simulate(halfWave(), { duration: 0.3 });
    const s = stats(r, 2, 0, 0.3);
    expect(Math.abs(s.max - 4.257)).toBeLessThan(0.03);
    expect(s.min).toBeGreaterThan(-0.01);
    expectClean(r);
  });

  it('平滑: 1000 µF でリプルが 0.4 V 以下、平均 3.7〜4.0 V', () => {
    const r = simulate(halfWave(1000e-6), { duration: 1 });
    const s = stats(r, 2, 0.5, 1);
    expect(s.max - s.min).toBeLessThanOrEqual(0.4);
    expect(s.mean).toBeGreaterThanOrEqual(3.7);
    expect(s.mean).toBeLessThanOrEqual(4.0);
    expectClean(r);
  });

  it('平滑(容量不足): 680 µF ではリプルが 0.4 V を超える', () => {
    const r = simulate(halfWave(680e-6), { duration: 1 });
    const s = stats(r, 2, 0.5, 1);
    expect(s.max - s.min).toBeGreaterThan(0.4);
    expectClean(r);
  });

  it('ブリッジ: 1000 µF + 330 µF で平均 4.4〜4.7 V、リプル 0.15 V 以下', () => {
    const r = simulate(bridge([1000e-6, 330e-6]), { duration: 1 });
    const s = stats(r, 3, 0.5, 1);
    expect(s.mean).toBeGreaterThanOrEqual(4.4);
    expect(s.mean).toBeLessThanOrEqual(4.7);
    expect(s.max - s.min).toBeLessThanOrEqual(0.15);
    expectClean(r);
  });

  it('ブリッジ(容量不足): 330 µF を外すとリプルが 0.15 V を超える', () => {
    const r = simulate(bridge([1000e-6]), { duration: 1 });
    const s = stats(r, 3, 0.5, 1);
    expect(s.max - s.min).toBeGreaterThan(0.15);
    expectClean(r);
  });
});
