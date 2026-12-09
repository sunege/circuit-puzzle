import { describe, expect, it } from 'vitest';
import { cancelLabSettingsReopen, requestLabSettingsReopen, takeLabSettingsReopen } from './labSettingsReopen';

describe('設定のシートの開き直しの頼み', () => {
  it('頼みがなければ null', () => {
    expect(takeLabSettingsReopen()).toBeNull();
  });

  it('1 回取り出したら消える', () => {
    requestLabSettingsReopen(120);
    expect(takeLabSettingsReopen()).toEqual({ scrollTop: 120 });
    expect(takeLabSettingsReopen()).toBeNull();
  });

  it('あとの頼みで置き換わる', () => {
    requestLabSettingsReopen(10);
    requestLabSettingsReopen(30);
    expect(takeLabSettingsReopen()).toEqual({ scrollTop: 30 });
  });

  it('取り消すと消える', () => {
    requestLabSettingsReopen(50);
    cancelLabSettingsReopen();
    expect(takeLabSettingsReopen()).toBeNull();
  });
});
