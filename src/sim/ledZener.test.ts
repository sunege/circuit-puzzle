import { describe, expect, it } from 'vitest';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

/** 時刻 t0 以降の node の電圧の最大・最小 */
function range(r: SimResult, node: number, t0: number): { max: number; min: number } {
  let max = -Infinity;
  let min = Infinity;
  for (let n = 0; n < r.times.length; n++) {
    if (r.times[n] < t0 - 1e-9) continue;
    max = Math.max(max, r.voltages[node][n]);
    min = Math.min(min, r.voltages[node][n]);
  }
  return { max, min };
}

const last = (a: Float64Array): number => a[a.length - 1];

/** 電源(節点 1)→ 抵抗 → 節点 2 → 素子 → 接地 */
function series(source: ElementSpec, ohms: number, device: ElementSpec): Netlist {
  return { nodeCount: 3, elements: [source, { kind: 'resistor', id: 'R', a: 1, b: 2, ohms }, device] };
}

const battery9: ElementSpec = { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 };

describe('LED', () => {
  it('9 V・680 Ω・LED で約 10.1 mA が流れ、両端は約 2.1 V', () => {
    const r = simulate(series(battery9, 680, { kind: 'led', id: 'L', anode: 2, cathode: 0 }), { duration: 0.01 });
    const amps = last(r.currents.L);
    expect(amps * 1000).toBeCloseTo(10.14, 1);
    expect(last(r.currents.B)).toBeCloseTo(amps, 6);
    expect(last(r.voltages[2])).toBeCloseTo(2 + 10 * amps, 6);
  });

  it('逆向きでは流れない', () => {
    const r = simulate(series(battery9, 680, { kind: 'led', id: 'L', anode: 0, cathode: 2 }), { duration: 0.01 });
    expect(last(r.currents.L)).toBe(0);
    expect(last(r.voltages[2])).toBeCloseTo(9, 3);
  });

  it('電圧が 2 V に届かなければ光らない(1.5 V)', () => {
    const b: ElementSpec = { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 1.5 };
    const r = simulate(series(b, 100, { kind: 'led', id: 'L', anode: 2, cathode: 0 }), { duration: 0.01 });
    expect(last(r.currents.L)).toBe(0);
  });
});

describe('ツェナーダイオード', () => {
  const zener = (anode: number, cathode: number): ElementSpec => ({ kind: 'zener', id: 'Z', anode, cathode, vz: 5.1 });

  it('9 V・470 Ω・ツェナー 5.1 V で OUT が 5.1 V 付近', () => {
    const r = simulate(series(battery9, 470, zener(0, 2)), { duration: 0.01 });
    const out = last(r.voltages[2]);
    expect(out).toBeGreaterThan(5.1);
    expect(out).toBeLessThan(5.15);
    // 電流はカソード → アノード向きなので、アノード → カソードの記録は負
    expect(last(r.currents.Z)).toBeCloseTo(-(9 - out) / 470.1, 4);
  });

  it('電源が ±1 V 揺れても OUT の揺れは 0.05 V 以内', () => {
    const source: ElementSpec = { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 1, hz: 10, offset: 9 };
    const r = simulate(series(source, 470, zener(0, 2)), { duration: 0.3 });
    const src = range(r, 1, 0);
    expect(src.max - src.min).toBeGreaterThan(1.9);
    const out = range(r, 2, 0);
    expect(out.max - out.min).toBeLessThan(0.05);
    expect(out.min).toBeGreaterThan(5.1);
  });

  it('降伏電圧より低い電源では流れない', () => {
    const b: ElementSpec = { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 3 };
    const r = simulate(series(b, 470, zener(0, 2)), { duration: 0.01 });
    expect(last(r.currents.Z)).toBe(0);
    expect(last(r.voltages[2])).toBeCloseTo(3, 3);
  });

  it('順向きにつなぐと約 0.7 V(ダイオードと同じ)', () => {
    const r = simulate(series(battery9, 10000, zener(2, 0)), { duration: 0.01 });
    const out = last(r.voltages[2]);
    expect(Math.abs(out - 0.7)).toBeLessThan(0.02);
    expect(last(r.currents.Z)).toBeCloseTo((out - 0.7) / 10, 6);
  });

  it('交流で順と降伏を行き来する(-0.7 V〜5.1 V に切られる)', () => {
    const source: ElementSpec = { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 9, hz: 10 };
    const r = simulate(series(source, 470, zener(0, 2)), { duration: 0.2 });
    const out = range(r, 2, 0);
    expect(out.max).toBeGreaterThan(5.1);
    expect(out.max).toBeLessThan(5.2);
    expect(out.min).toBeLessThan(-0.7);
    expect(out.min).toBeGreaterThan(-0.9);
    expect(r.warnings).toEqual([]);
  });
});

describe('ダイオードの電流の記録', () => {
  it('アノード → カソードの電流を currents に入れる', () => {
    const r = simulate(series(battery9, 1000, { kind: 'diode', id: 'D', anode: 2, cathode: 0 }), { duration: 0.01 });
    expect(last(r.currents.D)).toBeCloseTo(last(r.currents.B), 6);
    expect(last(r.currents.D)).toBeCloseTo((9 - 0.7) / 1010.1, 5);
  });
});
