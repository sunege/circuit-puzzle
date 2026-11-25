import { describe, expect, it } from 'vitest';
import { lockText } from './stageSelect';

describe('鍵の文(T50)', () => {
  it('条件が 1 つなら「面 N をクリアすると解放」、2 つなら「面 N か面 M をクリアすると解放」', () => {
    expect(lockText(3)).toBe('面 2 をクリアすると解放');
    expect(lockText(6)).toBe('面 5 をクリアすると解放');
    expect(lockText(5)).toBe('面 3 か面 4 をクリアすると解放');
  });
});
