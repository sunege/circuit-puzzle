import { describe, expect, it } from 'vitest';
import { allChapters } from './chapters';
import { expandRefs, refTable } from './refs';

const table = refTable([{ id: 1, lessons: [{ id: 'a' }] }]);

describe('refTable / expandRefs', () => {
  it('単元と章の番号に置き換える', () => {
    expect(expandRefs('前の [[a]] と [[章:a]]', table)).toBe('前の 1-1 と 第 1 章');
    expect(expandRefs('[[a]] と [[a]]', table)).toBe('1-1 と 1-1');
  });

  it('面の番号に置き換える(並びの i 番目 → i+1)', () => {
    const t = refTable([], [95, 12, 15]);
    expect(expandRefs('[[面:95]]・[[面:12]]、[[面:12]]〜[[番:15]]', t)).toBe('ステージ 1・ステージ 2、ステージ 2〜3');
    expect(() => expandRefs('[[面:7]]', t)).toThrow(/行き先がありません/);
  });

  it('入れ子をたどり、元の値は変えない', () => {
    const v = { n: 2, ok: true, none: null, list: [['[[a]]', 3], { t: '[[章:a]]' }] };
    const before = JSON.stringify(v);
    expect(expandRefs(v, table)).toEqual({ n: 2, ok: true, none: null, list: [['1-1', 3], { t: '第 1 章' }] });
    expect(JSON.stringify(v)).toBe(before);
  });

  it('表にない id は不正', () => {
    expect(() => expandRefs({ body: ['[[zz]]'] }, table)).toThrow(/body\[0\].*\[\[zz\]\] の行き先がありません/);
  });
});

describe('章の JSON', () => {
  const files = import.meta.glob('./data/chapter*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

  it('番号を直に書いていない([[id]]・[[章:id]] を使う)', () => {
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(18);
    for (const [path, text] of Object.entries(files)) {
      expect(text.match(/(?<![\w.\-−/])\d{1,2}-\d{1,2}(?![\w\-/])|第 \d{1,2} 章/g), path).toBeNull();
    }
  });

  it('ステージの番号を直に書いていない([[面:id]]・[[番:id]] を使う)', () => {
    for (const [path, text] of Object.entries(files)) {
      expect(text.match(/ステージ ?\d/g), path).toBeNull();
    }
  });

  it('読み込んだ結果に参照が残っていない', () => {
    // `[[` だけだと図の points(数の配列の配列)に当たる
    expect(JSON.stringify(allChapters()).match(/\[\[(章:|面:|番:|[a-z])/)).toBeNull();
  });
});
