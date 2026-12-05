import { describe, expect, it, vi } from 'vitest';
import { createTargetToggle } from './targetToggle';

describe('createTargetToggle', () => {
  it('目標と許容幅を別々に隠し、描き直しを頼む', () => {
    const refresh = vi.fn();
    const t = createTargetToggle(refresh);
    t.view().toggleTarget();
    expect(t.view().targetHidden).toBe(true);
    expect(t.view().bandHidden).toBe(false);
    t.view().toggleBand();
    expect(t.key()).toBe('tb');
    expect(refresh).toHaveBeenCalledTimes(2);
  });
  it('「出力」で両方を表示に戻す', () => {
    const t = createTargetToggle(() => {});
    t.view().toggleTarget();
    t.view().toggleBand();
    expect(t.show()).toBe(true);
    expect(t.view().targetHidden || t.view().bandHidden).toBe(false);
    expect(t.show()).toBe(false);
  });
});
