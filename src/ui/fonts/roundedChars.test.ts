import { describe, expect, it } from 'vitest';
import list from './rounded-chars.txt?raw';
import { roundedChars, roundedTitles } from './roundedChars';

const HOW = '丸ゴシックの文字が足りません。docs/architecture.md の 9 節の手順で作り直してください';
const have = new Set(list);
const missing = (text: string): string => [...new Set(text)].filter((c) => !have.has(c)).join('');

describe('丸ゴシックの文字の一覧', () => {
  it('題に使っている文字が全部ある', () => {
    expect(missing(roundedTitles().join('')), HOW).toBe('');
  });

  it('ボタンと見出しの文字が全部ある', () => {
    expect(missing(roundedChars()), HOW).toBe('');
  });
});
