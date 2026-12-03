import { describe, expect, it } from 'vitest';
import { levelsLabel, levelsLayout, wrapEm } from './levels';
import type { LevelsFigure } from './types';
import { illustNames } from './illust';
import chapter1 from './data/chapter1.json';

const three: LevelsFigure = {
  kind: 'levels',
  points: [{ label: '+', v: 9 }, { label: '真ん中', v: 6, hide: true }, { label: 'GND', v: 0 }],
  steps: ['1 kΩ で 3 V 下がる', ''],
};

describe('levelsLayout', () => {
  it('段の y が 9 → 6 → 0 の順に下がり、床の段は床と同じ', () => {
    const l = levelsLayout(three);
    const [a, b, c] = l.steps;
    expect(a!.y).toBeLessThan(b!.y);
    expect(b!.y).toBeLessThan(c!.y);
    expect(c!.y).toBeCloseTo(l.floorY);
    expect(l.floorY).toBeCloseTo(184);
  });
  it('床に近い段の名前は床の線の下へ(0.45 V は 5 V の 9% の高さ)', () => {
    const l = levelsLayout({ kind: 'levels', points: [{ label: '入力', v: 5 }, { label: 'OUT', v: 0.45 }, { label: 'GND', v: 0 }] });
    const [a, b, c] = l.steps;
    expect(a!.labelY).toBeCloseTo(a!.y + 17); // 高い段は今までどおり段の下
    expect(b!.labelY).toBeGreaterThan(l.floorY + 10); // 床の線にかからない
    expect(c!.labelY).toBeCloseTo(l.floorY + 17);
  });
  it('hide の値は「?」で、他は「9 V」', () => {
    const l = levelsLayout(three);
    expect(l.steps[1]!.value).toBe('?');
    expect(l.steps[0]!.value).toBe('9 V');
  });
  it('steps の矢印は下がる向き。空の説明は文字なし', () => {
    const l = levelsLayout(three);
    expect(l.links[0]!.arrow).toBe('down');
    expect(l.links[0]!.lines.length).toBeGreaterThan(0);
    expect(l.links[1]!.lines).toEqual([]);
  });
  it('同じ高さの段の間の文字は段の上、下がるなら線の右', () => {
    const l = levelsLayout({ kind: 'levels', points: [{ label: 'a', v: 9 }, { label: 'b', v: 9 }, { label: 'c', v: 0 }], steps: ['同じ', '下がる'] });
    expect(l.links[0]!.arrow).toBe('flat');
    expect(l.links[0]!.textY).toBeLessThan(l.steps[0]!.y - 20);
    expect(l.links[1]!.anchor).toBe('start');
    expect(l.links[1]!.textX).toBeGreaterThan(l.links[1]!.x);
  });
  it('上がるなら up。最大が 0 でも壊れない', () => {
    const up = levelsLayout({ kind: 'levels', points: [{ label: '−', v: 0 }, { label: '+', v: 1.5 }] });
    expect(up.links[0]!.arrow).toBe('up');
    const zero = levelsLayout({ kind: 'levels', points: [{ label: 'a', v: 0 }, { label: 'b', v: 0 }] });
    expect(zero.steps.every((s) => Number.isFinite(s.y) && s.y === zero.floorY)).toBe(true);
    expect(zero.links[0]!.arrow).toBe('flat');
  });
  it('小数は 1 桁まで、読み上げの文', () => {
    expect(levelsLayout({ kind: 'levels', points: [{ label: 'a', v: 1.5 }, { label: 'b', v: 0 }] }).steps[0]!.value).toBe('1.5 V');
    expect(levelsLabel(three)).toBe('高さの図: + 9 V、真ん中 ?、GND 0 V');
  });
  it('長い文字は全角 8 文字で折る', () => {
    expect(wrapEm('あいうえおかきくけこ')).toEqual(['あいうえおかきく', 'けこ']);
    expect(wrapEm('短い')).toEqual(['短い']);
    // 数と単位・英字の語の途中では折らない
    expect(wrapEm('ツェナーに 5.1 V', 6)).toEqual(['ツェナーに', '5.1 V']);
    expect(wrapEm('LED に 2.1 V', 6)).toEqual(['LED に', '2.1 V']);
    expect(wrapEm('上 10 kΩ', 3)).toEqual(['上', '10 kΩ']);
  });
});

describe('第 1 章の挿し絵', () => {
  it('名前がすべて illustNames() にある', () => {
    const names = new Set(illustNames());
    const found: string[] = [];
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === 'object') {
        const o = x as Record<string, unknown>;
        if (o.kind === 'illust' && typeof o.name === 'string') found.push(o.name);
        Object.values(o).forEach(walk);
      }
    };
    walk(chapter1);
    expect(found.length).toBeGreaterThan(0);
    for (const n of found) expect(names.has(n)).toBe(true);
  });
});
