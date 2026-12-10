import { describe, expect, it } from 'vitest';
import { readSourceParams, waveShape } from './source';
import { createStepper } from './stepper';
import { simulate } from './transient';
import type { ElementSpec, KeyEvent, Netlist, PeriodicWave } from './types';

const DIV = 1000 / 1000.1; // 内部抵抗 0.1 Ω と 1 kΩ の分圧

function keyboard(over: Partial<Extract<ElementSpec, { kind: 'keyboard' }>> = {}): ElementSpec {
  return { kind: 'keyboard', id: 'k', out: 1, gate: 2, com: 0, wave: 'square', amplitude: 5, hz: 1000, notes: [], ...over };
}

/** 音(節点 1)とゲート(節点 2)にそれぞれ 1 kΩ をつなぐ */
const loaded = (kb: ElementSpec): Netlist => ({
  nodeCount: 3,
  elements: [kb, { kind: 'resistor', id: 'ro', a: 1, b: 0, ohms: 1000 }, { kind: 'resistor', id: 'rg', a: 2, b: 0, ohms: 1000 }],
});

describe('のこぎり波', () => {
  it('waveShape(saw)', () => {
    expect(waveShape('saw', 0)).toBeCloseTo(0, 12);
    expect(waveShape('saw', 0.25)).toBeCloseTo(0.5, 12);
    expect(waveShape('saw', 0.5 - 1e-9)).toBeCloseTo(1, 6);
    expect(waveShape('saw', 0.5)).toBeCloseTo(-1, 12);
    expect(waveShape('saw', 0.75)).toBeCloseTo(-0.5, 12);
    expect(waveShape('saw', 1.25)).toBeCloseTo(0.5, 12);
  });

  it('readSourceParams が saw を読み、acSource でも使える', () => {
    const fail = (path: string, msg: string): never => {
      throw new Error(path + msg);
    };
    expect(readSourceParams({ amplitude: 1, hz: 10, wave: 'saw' }, 'p', fail).wave).toBe('saw');
    const r = simulate(
      {
        nodeCount: 2,
        elements: [
          { kind: 'acSource', id: 'v', pos: 1, neg: 0, amplitude: 5, hz: 1000, wave: 'saw' },
          { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1000 },
        ],
      },
      { duration: 0.0005, dt: 1e-5 },
    );
    expect(r.voltages[1][25]).toBeCloseTo(5 * 0.5 * (1000 / 1000.1), 6); // φ = 0.25
  });
});

describe('鍵盤の音', () => {
  it('押していなくても直前の高さ(hz)で鳴る', () => {
    const r = simulate(loaded(keyboard()), { duration: 0.001, dt: 1e-5 });
    for (let n = 0; n < 50; n++) expect(r.voltages[1][n]).toBeCloseTo(5 * DIV, 6);
    for (let n = 50; n < 100; n++) expect(r.voltages[1][n]).toBeCloseTo(-5 * DIV, 6);
    expect(r.voltages[1][0]).toBeCloseTo(4.9995, 3);
    expect(r.currents['k:out'][0]).toBeCloseTo(5 / 1000.1, 9);
    expect(r.short).toBeNull();
  });

  it('高さを変えても位相が続く', () => {
    const notes: KeyEvent[] = [{ t: 0.00025, hz: 2000 }];
    const r = simulate(loaded(keyboard({ wave: 'sine', notes })), { duration: 0.001, dt: 1e-5 });
    expect(r.voltages[1][25]).toBeCloseTo(5 * Math.sin(2 * Math.PI * 0.25) * DIV, 6);
    expect(r.voltages[1][26]).toBeCloseTo(5 * Math.sin(2 * Math.PI * 0.27) * DIV, 6);
    expect(r.voltages[1][27]).toBeCloseTo(5 * Math.sin(2 * Math.PI * 0.29) * DIV, 6);
  });

  it('出力が 1 A を超えるとショートになる(音だけ)', () => {
    const net: Netlist = { nodeCount: 2, elements: [keyboard({ out: 1, gate: 0 }), { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1e-3 }] };
    expect(simulate(net, { duration: 0.0001, dt: 1e-5 }).short?.elementId).toBe('k');
  });
});

describe('鍵盤のゲート', () => {
  it('押している間 9 V・離すと 0 V', () => {
    const notes: KeyEvent[] = [
      { t: 0.001, hz: 440 },
      { t: 0.003, hz: null },
    ];
    const r = simulate(loaded(keyboard({ notes })), { duration: 0.004, dt: 1e-4 });
    for (let n = 0; n <= 40; n++) {
      const t = n * 1e-4;
      const on = t >= 0.001 - 1e-9 && t < 0.003 - 1e-9;
      expect(r.voltages[2][n]).toBeCloseTo(on ? (9 * 1000) / 1100 : 0, 6);
    }
    expect(r.currents['k:gate'][15]).toBeCloseTo(9 / 1100, 9);
  });

  it('コンデンサを直接つないでもショートにならない', () => {
    const net: Netlist = {
      nodeCount: 3,
      elements: [
        keyboard({ out: 2, gate: 1, notes: [{ t: 0, hz: 440 }] }),
        { kind: 'resistor', id: 'ro', a: 2, b: 0, ohms: 1000 },
        { kind: 'capacitor', id: 'c', a: 1, b: 0, farads: 10e-6 },
      ],
    };
    const r = simulate(net, { duration: 0.01, dt: 1e-5 });
    expect(r.short).toBeNull();
    expect(Math.abs(r.currents['k:gate'][0])).toBeLessThan(0.09 + 1e-9);
  });
});

describe('Stepper の setKey と update', () => {
  const phaseStep = (hz: number): number => hz * 1e-5;

  it('setKey で押す・離す。離しても高さは残る', () => {
    const st = createStepper(loaded(keyboard({ wave: 'saw', hz: 440 })), { dt: 1e-5 });
    for (let i = 0; i < 10; i++) st.step();
    expect(st.voltage(2)).toBeCloseTo(0, 6);
    st.setKey('k', 880);
    st.step(); // n = 10: ゲートが 9 V、位相は 440 Hz 分で進んだまま
    expect(st.voltage(2)).toBeCloseTo((9 * 1000) / 1100, 6);
    const v10 = st.voltage(1);
    st.step(); // n = 11: 位相は 880 Hz 分進む
    const phase = (v: number): number => (((v / (5 * DIV) + 1) / 2 + 0.5) % 1); // saw: v = 2·frac(φ + 0.5) − 1 を φ へ戻す
    const dphi = (phase(st.voltage(1)) - phase(v10) + 1) % 1;
    expect(dphi).toBeCloseTo(phaseStep(880), 6);
    st.setKey('k', null);
    st.step();
    expect(st.voltage(2)).toBeCloseTo(0, 6);
    const v12 = st.voltage(1);
    st.step();
    const d2 = (phase(st.voltage(1)) - phase(v12) + 1) % 1;
    expect(d2).toBeCloseTo(phaseStep(880), 6); // 離しても 880 Hz のまま鳴り続ける
  });

  it('setKey の後は notes を見ない', () => {
    const st = createStepper(loaded(keyboard({ notes: [{ t: 0, hz: 440 }] })), { dt: 1e-5 });
    st.setKey('k', null);
    st.step();
    expect(st.voltage(2)).toBeCloseTo(0, 6);
  });

  it('update で波の形を替えても位相が続く', () => {
    const net = (wave: PeriodicWave): Netlist => loaded(keyboard({ wave }));
    const st = createStepper(net('sine'), { dt: 1e-5 });
    for (let i = 0; i < 30; i++) st.step();
    expect(st.update(net('square'))).toBe(true);
    st.step(); // n = 30: φ = 0.30(方形波は +)
    expect(st.voltage(1)).toBeCloseTo(5 * DIV, 6);
    for (let i = 0; i < 20; i++) st.step(); // n = 50: φ = 0.50 で −
    expect(st.voltage(1)).toBeCloseTo(-5 * DIV, 6);
  });

  it('端子が違えば update は false', () => {
    const st = createStepper(loaded(keyboard()), { dt: 1e-5 });
    expect(st.update(loaded(keyboard({ gate: 1 })))).toBe(false);
  });
});
