import { describe, expect, it } from 'vitest';
import type { SourceParams } from '../sim/types';
import { highOf, lowOf, parseNumber, phaseDeg, previewSpan, samePhase, showNumber, showTime, startsByRange, step125, stepLinear, windowNote, withCenter, withPhase, withRange, withSize } from './sourceModel';

const sq: SourceParams = { wave: 'square', amplitude: 5, hz: 1 };

describe('下・上・中心', () => {
  it('0〜5 V は amplitude 2.5・offset 2.5', () => {
    const p = withRange(sq, 0, 5);
    expect(p.amplitude).toBeCloseTo(2.5, 12);
    expect(p.offset).toBeCloseTo(2.5, 12);
    expect(lowOf(p)).toBeCloseTo(0, 12);
    expect(highOf(p)).toBeCloseTo(5, 12);
  });
  it('±5 V にすると offset を持たない', () => {
    const p = withRange(withRange(sq, 0, 5), -5, 5);
    expect(p.amplitude).toBeCloseTo(5, 12);
    expect('offset' in p).toBe(false);
  });
  it('amplitude が −9 の波は下 −9・上 9 と見せ、範囲を変えても符号が負のまま', () => {
    const p: SourceParams = { wave: 'sine', amplitude: -9, hz: 1 };
    expect(lowOf(p)).toBeCloseTo(-9, 12);
    expect(highOf(p)).toBeCloseTo(9, 12);
    const q = withRange(p, 0, 5);
    expect(q.amplitude).toBeCloseTo(-2.5, 12);
    expect(q.offset).toBeCloseTo(2.5, 12);
    expect(withRange(q, -3, 3).amplitude).toBeCloseTo(-3, 12);
    expect(withSize(q, 4).amplitude).toBe(-4);
  });
  it('一定の電圧(下 = 上)は amplitude 0', () => {
    expect(withRange(sq, 3, 3)).toMatchObject({ amplitude: 0, offset: 3 });
  });
  it('端数が出ない(1.55 ± 0.1)', () => {
    const p = withRange(sq, 1.45, 1.65);
    expect(p.amplitude).toBe(0.1);
    expect(p.offset).toBe(1.55);
    expect(withCenter(p, 0).offset).toBeUndefined();
  });
});

describe('初期位相', () => {
  it('度と周期の割合の行き来。0° は phase を持たない', () => {
    expect(withPhase(sq, 90).phase).toBeCloseTo(0.25, 12);
    expect(phaseDeg(withPhase(sq, -45))).toBeCloseTo(-45, 9);
    expect('phase' in withPhase(withPhase(sq, 90), 0)).toBe(false);
    expect(phaseDeg({ ...sq, phase: 1.25 })).toBeCloseTo(90, 9);
  });
  it('−90° と 270° は同じ向き', () => {
    expect(samePhase(-90, 270)).toBe(true);
    expect(samePhase(360, 0)).toBe(true);
    expect(samePhase(90, 270)).toBe(false);
  });
});

describe('開いたときの見せ方', () => {
  it('中心が 0 でなく、下が 0 V か方形なら「下と上」', () => {
    expect(startsByRange(withRange(sq, 0, 5))).toBe(true);
    expect(startsByRange(withRange({ wave: 'sine', amplitude: 1, hz: 1 }, 0, 9))).toBe(true);
    expect(startsByRange(withRange(sq, 1, 4))).toBe(true);
  });
  it('それ以外は「中心と大きさ」(0.2 V・中心 1.55 V の増幅の入力など)', () => {
    expect(startsByRange({ wave: 'sine', amplitude: 5, hz: 1 })).toBe(false);
    expect(startsByRange({ wave: 'sine', amplitude: 0.2, hz: 1, offset: 1.55 })).toBe(false);
  });
});

describe('次の値', () => {
  it('1-2-5', () => {
    expect(step125(1, 1)).toBe(2);
    expect(step125(2, 1)).toBe(5);
    expect(step125(5, 1)).toBe(10);
    expect(step125(440, 1)).toBe(500);
    expect(step125(440, -1)).toBe(200);
    expect(step125(10, -1)).toBe(5);
    expect(step125(0.01, -1)).toBe(0.005);
    expect(step125(0, 1)).toBe(0.001);
  });
  it('等間隔', () => {
    expect(stepLinear(3.3, 1, 1)).toBe(4);
    expect(stepLinear(3.3, -1, 1)).toBe(3);
    expect(stepLinear(3, 1, 1)).toBe(4);
    expect(stepLinear(3, -1, 1)).toBe(2);
    expect(stepLinear(0, -1, 0.5)).toBe(-0.5);
    expect(stepLinear(50, 1, 5)).toBe(55);
    expect(stepLinear(33, -1, 5)).toBe(30);
  });
});

describe('数の読み取りと表示', () => {
  it('読む', () => {
    expect(parseNumber('-3.3')).toBe(-3.3);
    expect(parseNumber('−3.3')).toBe(-3.3);
    expect(parseNumber('1.5k')).toBe(1500);
    expect(parseNumber('100m')).toBeCloseTo(0.1, 12);
    expect(parseNumber('２０')).toBe(20);
    expect(parseNumber('5V')).toBe(5);
    expect(parseNumber('440 Hz')).toBe(440);
    expect(parseNumber('.5')).toBe(0.5);
  });
  it('読めなければ null', () => {
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('  ')).toBeNull();
    expect(parseNumber('1.2.3')).toBeNull();
  });
  it('表示', () => {
    expect(showNumber(-3.3)).toBe('−3.3');
    expect(showNumber(141.42135)).toBe('141.4');
    expect(showNumber(0.1 + 0.2)).toBe('0.3');
    expect(showTime(0.00025)).toBe('250 µs');
    expect(showTime(0.001)).toBe('1 ms');
    expect(showTime(2)).toBe('2 s');
  });
});

describe('見本に描く時間', () => {
  it('ふつうは遅いほうの成分の 2 周期', () => {
    expect(previewSpan({ wave: 'sine', amplitude: 1, hz: 4 })).toBeCloseTo(0.5, 12);
    expect(previewSpan({ wave: 'sine', amplitude: 1, hz: 1000, extra: { amplitude: 1, hz: 20 } })).toBeCloseTo(0.1, 12);
  });
  it('合成波がビット列なら、その全部のマスが入る', () => {
    expect(previewSpan({ amplitude: 1, hz: 1000, extra: { wave: 'bits', bits: '0011', amplitude: 1, hz: 10 } })).toBeCloseTo(0.4, 12);
  });
  it('はじいた音は一定、雑音は 20 周期', () => {
    expect(previewSpan({ wave: 'pluck', amplitude: 1, hz: 440 })).toBe(0.4);
    expect(previewSpan({ wave: 'noise', amplitude: 1, hz: 100 })).toBeCloseTo(0.2, 12);
  });
});

describe('観測時間の注意', () => {
  const bits: SourceParams = { wave: 'bits', bits: '0011', amplitude: 2.5, offset: 2.5, hz: 1 };
  it('ビット列は、出しきれないときだけ', () => {
    expect(windowNote(bits, 2, false)).toBe('観測時間 2 s では 4 マスのうち 2 マスまで出ます。実験室の「設定」で長くできます');
    expect(windowNote({ ...bits, hz: 1.6 }, 2, false)).toContain('3.2 マスまで');
    expect(windowNote({ ...bits, hz: 2 }, 2, false)).toBeNull();
    expect(windowNote(bits, 5, false)).toBeNull();
  });
  it('ほかの波は、1 周期に届かないときだけ。くり返さない波には出さない', () => {
    expect(windowNote({ amplitude: 5, hz: 0.1 }, 2, false)).toBe('観測時間 2 s では 1 周期(10 s)の途中まで出ます。実験室の「設定」で長くできます');
    expect(windowNote({ amplitude: 5, hz: 0.5 }, 2, false)).toBeNull();
    expect(windowNote({ wave: 'noise', amplitude: 5, hz: 0.1 }, 2, false)).toBeNull();
  });
  it('主の波が出きって、合成波が出きらないとき', () => {
    expect(windowNote({ amplitude: 5, hz: 10, extra: { amplitude: 1, hz: 0.1 } }, 2, false)).toBe('観測時間 2 s では 合成波の 1 周期(10 s)の途中まで出ます。実験室の「設定」で長くできます');
  });
  it('粗い計算の注意が先', () => {
    expect(windowNote({ amplitude: 5, hz: 10000 }, 2, true)).toBe('観測時間 2 s では細かく計算しきれません。実験室の「設定」で短くできます');
  });
});
