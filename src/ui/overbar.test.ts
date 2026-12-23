import { describe, expect, it } from 'vitest';
import { overbarParts } from './overbar';

describe('overbarParts', () => {
  it('上線つきの 1 文字だけを分け、合成文字を除く', () => {
    expect(overbarParts('S\u0304 を 0 に。Q\u0304')).toEqual([
      { text: 'S', bar: true },
      { text: ' を 0 に。', bar: false },
      { text: 'Q', bar: true },
    ]);
    expect(overbarParts('上線なし')).toEqual([{ text: '上線なし', bar: false }]);
  });
});
