// 音の面の入力(inputSource。T250): 検証・入力の波・音の物差し・凡例の項目。
import { describe, expect, it } from 'vitest';
import { ampSoundScaleV, showsInputSound } from '../ui/screens/ampSoundButtons';
import { standardLegendItems } from '../ui/graphLegend';
import { sourceEmf } from '../sim/source';
import type { SourceParams } from '../sim/types';
import { getStage } from './index';
import { inputWave } from './inputWave';
import { validateStage } from './validate';

const clone = (id: number): Record<string, unknown> => JSON.parse(JSON.stringify(getStage(id)));

describe('inputSource の検証', () => {
  it('id 105〜111 は通り、inputSource が f1', () => {
    for (let id = 105; id <= 111; id++) {
      expect(getStage(id).inputSource).toBe('f1');
      expect(validateStage(clone(id))).toBeTruthy();
    }
  });
  it('存在しない id・acSource 以外・sound のない面は拒む', () => {
    expect(() => validateStage({ ...clone(105), inputSource: 'zz' })).toThrow();
    const noSource = clone(105);
    (noSource.fixedParts as { id: string; type: string }[])[0].type = 'resistor';
    expect(() => validateStage(noSource)).toThrow();
    const silent = { ...clone(105), sound: undefined, soundScaleV: undefined };
    expect(() => validateStage(silent)).toThrow();
  });
});

describe('入力の波と物差し', () => {
  it('id 105: 点の数と t = 0.0005 の値(はじいた音)', () => {
    const st = getStage(105);
    const w = inputWave(st);
    expect(w?.values.length).toBe(Math.round(st.durationS / (st.dtS ?? 1e-3)) + 1);
    const params = st.fixedParts[0].params as SourceParams;
    expect(sourceEmf(params, 0.0005)).toBeCloseTo(0.976923, 5); // T246 の pluck の値
    expect(w?.values[13]).toBeCloseTo(sourceEmf(params, 13 * 4e-5), 12); // 0.0005 は刻みの間なので隣の点
    expect(w?.times[13]).toBeCloseTo(0.00052, 12);
  });
  it('inputSource のない面は null', () => {
    expect(inputWave(getStage(102))).toBeNull();
    expect(showsInputSound(getStage(102))).toBe(false);
    expect(showsInputSound(getStage(105))).toBe(true);
  });
  it('音の物差し: max(soundScaleV, 入力の最大)', () => {
    expect(ampSoundScaleV(getStage(105))).toBe(5);
    expect(ampSoundScaleV(getStage(106))).toBeCloseTo(1.6178, 3);
    expect(ampSoundScaleV(getStage(111))).toBeCloseTo(1.6178, 3);
  });
});

describe('凡例の「入力」', () => {
  const base = { lab: false, band: false, ripple: false, measured: true, live: false, probeLabels: ['OUT1'] };
  it('inputToggle があるときだけ出る', () => {
    expect(standardLegendItems(base).some((it) => it.text === '入力')).toBe(false);
    const items = standardLegendItems({ ...base, inputToggle: { hidden: true, toggle: () => {} } });
    expect(items.find((it) => it.text === '入力')?.own?.hidden).toBe(true);
  });
});
