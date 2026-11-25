import { describe, expect, it } from 'vitest';
import { positionToSetting, settingSliderLabel, settingToPosition, stepSetting } from './valueSlider';

describe('調整のスライダ', () => {
  it('setting と位置(0〜1000)を往復する', () => {
    expect(settingToPosition(0.411)).toBe(411);
    expect(positionToSetting(411)).toBe(0.411);
    expect(settingToPosition(1)).toBe(1000);
    expect(positionToSetting(0)).toBe(0);
  });

  it('−/＋ は 0.001 ずつ、0〜1 に収める', () => {
    expect(stepSetting(0.5, 1)).toBe(0.501);
    expect(stepSetting(0.5, -10)).toBe(0.49);
    expect(stepSetting(0.995, 10)).toBe(1);
    expect(stepSetting(0.003, -10)).toBe(0);
  });

  it('スライダの名前', () => {
    expect(settingSliderLabel('pot')).toBe('中点の位置');
    expect(settingSliderLabel('varcap')).toBe('容量');
  });
});
