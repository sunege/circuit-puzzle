import { describe, expect, it } from 'vitest';
import { LAB_AUDIO_DURATIONS, LAB_DURATIONS, withCurrentValue } from '../stages/lab';
import { decadeLayout } from './labSettingsModel';

describe('decadeLayout', () => {
  it('通常の観測時間は桁ごとに行を改めて 3 列', () => {
    const r = decadeLayout(LAB_DURATIONS);
    expect([...r.starts]).toEqual([0.01, 0.1, 1, 10]);
    expect(r.columns).toBe(3);
  });

  it('音響の観測時間(1・2・4 s)も同じ', () => {
    const r = decadeLayout(LAB_AUDIO_DURATIONS);
    expect([...r.starts]).toEqual([0.01, 0.1, 1]);
    expect(r.columns).toBe(3);
  });

  it('一覧にない値が足されて 4 つになる桁があれば 4 列', () => {
    expect(decadeLayout(withCurrentValue(LAB_DURATIONS, 0.6)).columns).toBe(4);
  });

  it('一覧より小さい桁の値は、その値だけの行になる', () => {
    const r = decadeLayout(withCurrentValue(LAB_DURATIONS, 0.006));
    expect([...r.starts]).toEqual([0.006, 0.01, 0.1, 1, 10]);
    expect(r.columns).toBe(3);
  });
});
