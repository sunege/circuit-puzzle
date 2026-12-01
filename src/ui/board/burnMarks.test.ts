import { describe, expect, it } from 'vitest';
import { marksAt } from './burnMarks';

describe('marksAt', () => {
  const burned = [{ partId: 'a', atS: 1 }];
  const hot = [{ partId: 'b', atS: 0.08 }];
  it('時刻が atS に届いた部品だけを返す', () => {
    expect(marksAt(burned, hot, 0)).toEqual({ burned: [], hot: [] });
    expect(marksAt(burned, hot, 0.5)).toEqual({ burned: [], hot: ['b'] });
    expect(marksAt(burned, hot, 1)).toEqual({ burned: ['a'], hot: ['b'] });
  });
});
