import { describe, expect, it } from 'vitest';
import { debugEnabled } from './debugSection';

describe('debugEnabled(T79)', () => {
  it('開発時は出す', () => expect(debugEnabled('', true)).toBe(true));
  it('?debug・?debug=1 で出す', () => {
    expect(debugEnabled('?debug', false)).toBe(true);
    expect(debugEnabled('?debug=1', false)).toBe(true);
  });
  it('どちらもなければ出さない', () => {
    expect(debugEnabled('', false)).toBe(false);
    expect(debugEnabled('?other=1', false)).toBe(false);
  });
});
