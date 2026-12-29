import { describe, expect, it } from 'vitest';
import { readSourceParams, sourceEmf, waveShape } from './source';
import { simulate } from './transient';
import type { Netlist, SourceParams } from './types';

const fail = (path: string, msg: string): never => {
  throw new Error(`${path} ${msg}`);
};

describe('waveShape', () => {
  it('正弦波: 0 → +1(1/4 周期)→ 0 → −1(3/4 周期)', () => {
    expect(waveShape('sine', 0)).toBeCloseTo(0, 12);
    expect(waveShape('sine', 0.25)).toBeCloseTo(1, 12);
    expect(waveShape('sine', 0.75)).toBeCloseTo(-1, 12);
  });

  it('方形波: t = 0 で +1、半周期から −1、1 周期で +1 に戻る', () => {
    expect(waveShape('square', 0)).toBe(1);
    expect(waveShape('square', 0.25)).toBe(1);
    expect(waveShape('square', 0.4999)).toBe(1);
    expect(waveShape('square', 0.5)).toBe(-1);
    expect(waveShape('square', 0.75)).toBe(-1);
    expect(waveShape('square', 1)).toBe(1);
    expect(waveShape('square', 2.5)).toBe(-1);
  });

  it('方形波: 浮動小数の誤差で境目がぶれない(n·Δt·hz がちょうど境目より少し小さく出る場合)', () => {
    // hz·t がちょうど境目のはずが、誤差でわずかに手前に出ても −1(境目の直後の値)になる
    expect(waveShape('square', 0.5 - 1e-12)).toBe(-1);
    expect(waveShape('square', 1 - 1e-12)).toBe(1);
    // 刻みで数えた時刻: 1 ms × 500 ステップ × 1 Hz
    expect(waveShape('square', 500 * 1e-3 * 1)).toBe(-1);
  });

  it('三角波: 0 から上がり、1/4 周期で +1、1/2 で 0、3/4 周期で −1', () => {
    expect(waveShape('triangle', 0)).toBeCloseTo(0, 12);
    expect(waveShape('triangle', 0.125)).toBeCloseTo(0.5, 12);
    expect(waveShape('triangle', 0.25)).toBeCloseTo(1, 12);
    expect(waveShape('triangle', 0.5)).toBeCloseTo(0, 12);
    expect(waveShape('triangle', 0.75)).toBeCloseTo(-1, 12);
    expect(waveShape('triangle', 0.875)).toBeCloseTo(-0.5, 12);
    expect(waveShape('triangle', 1.25)).toBeCloseTo(1, 12);
  });
});

describe('sourceEmf', () => {
  it('wave なしは今までの正弦波 A·sin(2πft)', () => {
    const p: SourceParams = { amplitude: 5, hz: 10 };
    for (const t of [0, 0.013, 0.025, 0.05, 0.075, 0.2]) {
      expect(sourceEmf(p, t)).toBeCloseTo(5 * Math.sin(2 * Math.PI * 10 * t), 12);
    }
  });

  it('方形波 0〜5 V・1 Hz: t = 0 で 5 V、半周期の直後で 0 V', () => {
    const p: SourceParams = { amplitude: 2.5, hz: 1, wave: 'square', offset: 2.5 };
    expect(sourceEmf(p, 0)).toBeCloseTo(5, 12);
    expect(sourceEmf(p, 0.25)).toBeCloseTo(5, 12);
    expect(sourceEmf(p, 0.501)).toBeCloseTo(0, 12);
  });

  it('三角波 ±1 V・2 Hz: 1/4 周期(0.125 s)で +1 V、3/4 周期で −1 V', () => {
    const p: SourceParams = { amplitude: 1, hz: 2, wave: 'triangle' };
    expect(sourceEmf(p, 0)).toBeCloseTo(0, 12);
    expect(sourceEmf(p, 0.125)).toBeCloseTo(1, 12);
    expect(sourceEmf(p, 0.25)).toBeCloseTo(0, 12);
    expect(sourceEmf(p, 0.375)).toBeCloseTo(-1, 12);
  });

  it('合成波は、主の波と同じ項目(形・中心・位相・デューティ比・ビット列)を持てる', () => {
    const main: SourceParams = { amplitude: 1, hz: 3 };
    const extras: SourceParams[] = [
      { wave: 'square', amplitude: 2.5, offset: 2.5, hz: 10, phase: 0.25, duty: 0.2, mod: { depth: 0.5, hz: 4 } },
      { wave: 'bits', bits: '0110', amplitude: 2.5, offset: 2.5, hz: 10 },
      { wave: 'noise', seed: 7, amplitude: 1, hz: 50 },
      { wave: 'pluck', amplitude: 1, hz: 440 },
    ];
    for (const extra of extras) {
      expect(readSourceParams({ ...main, extra }, 'p', (at, msg) => { throw new Error(at + msg); })).toEqual({ ...main, extra });
      for (const t of [0, 0.013, 0.111, 0.27]) expect(sourceEmf({ ...main, extra }, t)).toBeCloseTo(sourceEmf(main, t) + sourceEmf(extra, t), 12);
    }
    expect(() => readSourceParams({ ...main, extra: { wave: 'bits', amplitude: 1, hz: 1 } }, 'p', (at, msg) => { throw new Error(at + msg); })).toThrow('p.extra.bits');
  });

  it('extra は 2 つ目の正弦波を足す', () => {
    const p: SourceParams = { amplitude: 5, hz: 10, offset: 1, extra: { amplitude: 1, hz: 200 } };
    for (const t of [0, 0.00125, 0.025, 0.0311]) {
      const expected = 1 + 5 * Math.sin(2 * Math.PI * 10 * t) + Math.sin(2 * Math.PI * 200 * t);
      expect(sourceEmf(p, t)).toBeCloseTo(expected, 12);
    }
  });
});

describe('readSourceParams', () => {
  it('正しい params を読む(省いたものは入れない)', () => {
    expect(readSourceParams({ amplitude: 5, hz: 10 }, 'p', fail)).toEqual({ amplitude: 5, hz: 10 });
    expect(
      readSourceParams({ amplitude: 2, hz: 1, wave: 'square', offset: 2, extra: { amplitude: 1, hz: 50 } }, 'p', fail),
    ).toEqual({ amplitude: 2, hz: 1, wave: 'square', offset: 2, extra: { amplitude: 1, hz: 50 } });
  });

  it('不正な params は場所つきで拒む', () => {
    expect(() => readSourceParams({ amplitude: 5 }, 'p', fail)).toThrow('p.hz');
    expect(() => readSourceParams({ amplitude: 5, hz: 0 }, 'p', fail)).toThrow('p.hz は正の数');
    expect(() => readSourceParams({ amplitude: Infinity, hz: 1 }, 'p', fail)).toThrow('p.amplitude');
    expect(() => readSourceParams({ amplitude: 1, hz: 1, wave: 'sawtooth' }, 'p', fail)).toThrow('p.wave');
    expect(() => readSourceParams({ amplitude: 1, hz: 1, offset: '1' }, 'p', fail)).toThrow('p.offset');
    expect(() => readSourceParams({ amplitude: 1, hz: 1, extra: { amplitude: 1, hz: -5 } }, 'p', fail)).toThrow('p.extra.hz');
    expect(() => readSourceParams({ amplitude: 1, hz: 1, extra: 3 }, 'p', fail)).toThrow('p.extra');
    expect(() => readSourceParams(null, 'p', fail)).toThrow('p');
  });
});

describe('AM(mod)', () => {
  const A: SourceParams = { amplitude: 6, hz: 5000, mod: { depth: 0.5, hz: 100 } };
  const formula = (t: number): number => 6 * Math.sin(2 * Math.PI * 5000 * t) * (1 + 0.5 * Math.sin(2 * Math.PI * 100 * t));

  it('式どおり(音の山の近くは振れ幅 9 V、谷の近くは 3 V)', () => {
    expect(sourceEmf(A, 0.00255)).toBeCloseTo(formula(0.00255), 9);
    expect(Math.abs(sourceEmf(A, 0.00255))).toBeCloseTo(9, 1);
    expect(sourceEmf(A, 0.00755)).toBeCloseTo(formula(0.00755), 9);
    expect(Math.abs(sourceEmf(A, 0.00755))).toBeCloseTo(3, 1);
  });

  it('mod がなければ今と同じ値', () => {
    const { mod: _m, ...plain } = A;
    for (const t of [0, 0.00013, 0.00255]) expect(sourceEmf(plain, t)).toBeCloseTo(6 * Math.sin(2 * Math.PI * 5000 * t), 12);
  });

  it('足す波にも mod を付けられる', () => {
    const p: SourceParams = { ...A, extra: { amplitude: 6, hz: 8000, mod: { depth: 0.5, hz: 150 } } };
    for (const t of [0.00013, 0.00255, 0.00755, 0.0123]) {
      const e = 6 * Math.sin(2 * Math.PI * 8000 * t) * (1 + 0.5 * Math.sin(2 * Math.PI * 150 * t));
      expect(sourceEmf(p, t)).toBeCloseTo(formula(t) + e, 9);
    }
  });

  it('readSourceParams: 正しい mod を読み、不正な mod を拒む', () => {
    const ok = { amplitude: 6, hz: 5000, mod: { depth: 0.5, hz: 100 }, extra: { amplitude: 6, hz: 8000, mod: { depth: 1, hz: 150 } } };
    expect(readSourceParams(ok, 'p', fail)).toEqual(ok);
    expect(() => readSourceParams({ ...ok, mod: { depth: -0.1, hz: 100 } }, 'p', fail)).toThrow('p.mod.depth');
    expect(() => readSourceParams({ ...ok, mod: { depth: 1.5, hz: 100 } }, 'p', fail)).toThrow('p.mod.depth');
    expect(() => readSourceParams({ ...ok, mod: { depth: 0.5, hz: 0 } }, 'p', fail)).toThrow('p.mod.hz');
    expect(() => readSourceParams({ ...ok, extra: { amplitude: 1, hz: 1, mod: { depth: 2, hz: 1 } } }, 'p', fail)).toThrow('p.extra.mod.depth');
    expect(() => readSourceParams({ amplitude: 1, hz: 100, wave: 'noise', mod: { depth: 0.5, hz: 10 } }, 'p', fail)).toThrow('p.mod');
  });

  it('アンテナ(2 局)→ 4.7 kΩ → LC のタンク: 10 ms 以降の最大が 2.0〜2.7 V', () => {
    const net: Netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'acSource', id: 'S', pos: 1, neg: 0, ...A, extra: { amplitude: 6, hz: 8000, mod: { depth: 0.5, hz: 150 } } },
        { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 4700 },
        { kind: 'inductor', id: 'L', a: 2, b: 0, henries: 2.2e-3 },
        { kind: 'capacitor', id: 'C', a: 2, b: 0, farads: 0.47e-6 },
      ],
    };
    const r = simulate(net, { duration: 0.03, dt: 1e-6 });
    let max = 0;
    r.voltages[2].forEach((v, i) => {
      if (i * 1e-6 >= 0.01) max = Math.max(max, Math.abs(v));
    });
    expect(max).toBeGreaterThan(2.0);
    expect(max).toBeLessThan(2.7);
  });
});

describe('方形波を RC に入れる', () => {
  // 0〜5 V・1 Hz の方形波 → 1 kΩ → 100 µF → 接地。τ = 0.1 s
  const net: Netlist = {
    nodeCount: 3,
    elements: [
      { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 2.5, hz: 1, wave: 'square', offset: 2.5 },
      { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 1000 },
      { kind: 'capacitor', id: 'C', a: 2, b: 0, farads: 1e-4 },
    ],
  };
  const r = simulate(net, { duration: 1 });
  const vc = (t: number): number => r.voltages[2][Math.round(t / 1e-3)];
  const tau = 0.1;
  const rel = (a: number, e: number): number => Math.abs(a - e) / Math.abs(e);

  // 後退オイラー(Δt/τ = 1%)は t = 0 から入力が入るぶん 1 ステップ先に進むので、立ち上がりの早いうちは 1% 強ずれる
  it('立ち上がり: Vc = 5(1 − e^(−t/τ))', () => {
    expect(vc(0)).toBeGreaterThan(0); // t = 0 で 5 V が入っている
    for (const t of [0.05, 0.1, 0.2, 0.3]) {
      expect(rel(vc(t), 5 * (1 - Math.exp(-t / tau)))).toBeLessThan(0.02);
    }
  });

  it('半周期で 0 V に落ちると、Vc は τ で下がる', () => {
    const v0 = 5 * (1 - Math.exp(-0.5 / tau));
    for (const dt of [0.05, 0.1, 0.2]) {
      expect(rel(vc(0.5 + dt), v0 * Math.exp(-dt / tau))).toBeLessThan(0.02);
    }
  });
});

describe('雑音の信号源', () => {
  const net: Netlist = {
    nodeCount: 3,
    elements: [
      { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 5, hz: 1000, wave: 'noise', seed: 1 },
      { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 1000 },
      { kind: 'capacitor', id: 'C', a: 2, b: 0, farads: 1e-6 },
    ],
  };
  const dt = 1 / 40000;
  const r = simulate(net, { duration: 0.2, dt });
  const rms = (node: number): number => {
    let sq = 0;
    let n = 0;
    for (let i = Math.round(0.02 / dt); i < r.voltages[node].length; i++) {
      sq += r.voltages[node][i] ** 2;
      n++;
    }
    return Math.sqrt(sq / n);
  };
  it('入力 ≈ 1.6696 V・RC 出力 ≈ 0.6639 V(実効値)', () => {
    expect(Math.abs(rms(1) - 1.6696) / 1.6696).toBeLessThan(0.02);
    expect(Math.abs(rms(2) - 0.6639) / 0.6639).toBeLessThan(0.02);
  });
  it('readSourceParams は seed と noise を読み、不正な seed は拒む', () => {
    expect(readSourceParams({ amplitude: 1, hz: 1, wave: 'noise', seed: 3 }, 'p', fail)).toEqual({ amplitude: 1, hz: 1, wave: 'noise', seed: 3 });
    for (const seed of [1.5, -1, 2147483648]) {
      expect(() => readSourceParams({ amplitude: 1, hz: 1, wave: 'noise', seed }, 'p', fail)).toThrow();
    }
  });
});

describe('はじいた音(pluck)', () => {
  const near = (a: number, e: number): void => expect(Math.abs(a - e)).toBeLessThanOrEqual(Math.max(1e-6, Math.abs(e) * 1e-3));
  it('波形の値', () => {
    const p: SourceParams = { amplitude: 1, hz: 440, wave: 'pluck' };
    near(sourceEmf(p, 0), 0);
    near(sourceEmf(p, 0.0005), 0.976923);
    near(sourceEmf(p, 0.0013), -0.210106);
    near(sourceEmf(p, 0.0371), 0.380172);
    near(sourceEmf(p, 0.2003), 0.131233);
    near(sourceEmf({ amplitude: 2, hz: 220, wave: 'pluck' }, 0.0013), 1.220247);
  });
  it('0〜1.2 s の最大', () => {
    let m = 0;
    for (let i = 0; i <= 30000; i++) m = Math.max(m, Math.abs(sourceEmf({ amplitude: 1, hz: 440, wave: 'pluck' }, i * 4e-5)));
    near(m, 1.6178);
  });
  it('読み込み: pluck は読めて、mod は拒む', () => {
    const fail = (path: string, msg: string): never => {
      throw new Error(`${path} ${msg}`);
    };
    expect(readSourceParams({ amplitude: 1, hz: 440, wave: 'pluck' }, 'p', fail).wave).toBe('pluck');
    expect(() => readSourceParams({ amplitude: 1, hz: 440, wave: 'pluck', mod: { depth: 0.5, hz: 5 } }, 'p', fail)).toThrow();
  });
});
