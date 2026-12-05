import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRepeater } from './holdRepeat';

describe('createRepeater', () => {
  afterEach(() => vi.useRealTimers());
  it('押すと 1 回、押し続けると増え、離すと止まる', () => {
    vi.useFakeTimers();
    let n = 0;
    const r = createRepeater(() => n++);
    r.start();
    expect(n).toBe(1);
    vi.advanceTimersByTime(399);
    expect(n).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(n).toBeGreaterThan(5);
    r.stop();
    const m = n;
    vi.advanceTimersByTime(1000);
    expect(n).toBe(m);
  });
  it('canRun が false になると止まる', () => {
    vi.useFakeTimers();
    let n = 0;
    let ok = true;
    createRepeater(() => n++, () => ok).start();
    vi.advanceTimersByTime(600);
    ok = false;
    const m = n;
    vi.advanceTimersByTime(1000);
    expect(n).toBe(m);
  });
});
