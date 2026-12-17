import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DESK_GOODS, DESK_KITS } from './deskModel';
import { DESK_ICON_IDS, deskIcon, deskKitIcon, deskPlantIcon, headerIcon, labIcon, shopIcon, speakerIcon } from './deskIcons';

// テストは DOM なし(node)なので、createElementNS だけの小さな偽物で絵を組み立てる
interface FakeEl {
  tagName: string;
  attrs: Map<string, string>;
  children: FakeEl[];
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  append(c: FakeEl): void;
}
const fakeDocument = {
  createElementNS(_ns: string, tag: string): FakeEl {
    const el: FakeEl = {
      tagName: tag,
      attrs: new Map(),
      children: [],
      setAttribute(k, v) {
        el.attrs.set(k, v);
      },
      getAttribute(k) {
        return el.attrs.get(k) ?? null;
      },
      append(c) {
        el.children.push(c);
      },
    };
    return el;
  },
};

beforeEach(() => {
  vi.stubGlobal('document', fakeDocument);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('deskIcon', () => {
  it('8 つの飾りの id で SVG を返す', () => {
    expect([...DESK_ICON_IDS].sort()).toEqual(DESK_GOODS.map((g) => g.id).sort());
    for (const g of DESK_GOODS) {
      const svg = deskIcon(g.id) as unknown as FakeEl;
      expect(svg.tagName).toBe('svg');
      expect(svg.getAttribute('viewBox')).toBe('0 0 40 40');
      expect(svg.getAttribute('data-desk')).toBe(g.id);
      expect(svg.children.length).toBeGreaterThan(0);
    }
  });
  it('机のキットの絵は飾りの id には入らず、別に作れる', () => {
    for (const k of DESK_KITS) {
      expect(DESK_ICON_IDS).not.toContain(k.id);
      const svg = deskKitIcon(k.id) as unknown as FakeEl;
      expect(svg.getAttribute('data-desk')).toBe(k.id);
      expect(svg.children.length).toBeGreaterThan(2);
    }
    expect(() => deskKitIcon('desk-nope')).toThrow();
  });
  it('知らない id は例外', () => {
    expect(() => deskIcon('desk-nope')).toThrow();
  });
});

describe('動かす部分の目印(T301)', () => {
  const classes = (el: FakeEl): string[] => [el.getAttribute('class') ?? '', ...el.children.flatMap(classes)];
  const has = (id: string, cls: string): boolean => classes(deskIcon(id) as unknown as FakeEl).some((c) => c.split(' ').includes(cls));
  const parts = (el: FakeEl): string[] => [el.getAttribute('data-part') ?? '', ...el.children.flatMap(parts)].filter(Boolean);
  it('マグ・ごて・ブレッドボードに目印がある', () => {
    expect(parts(deskIcon('desk-mug') as unknown as FakeEl)).toContain('mug-fill');
    expect(has('desk-mug', 'dp-steam')).toBe(true);
    expect(has('desk-iron', 'dp-glow')).toBe(true);
    expect(has('desk-iron', 'dp-tip')).toBe(true);
    const slots = classes(deskIcon('desk-breadboard') as unknown as FakeEl).filter((c) => c === 'dp-led');
    expect(slots).toHaveLength(5);
  });
  it('植物は 5 段の絵があり、ショップの見本(deskIcon)は葉 3 枚(段 1)と同じ', () => {
    const leaves = (stage: number): number => classes(deskPlantIcon(stage) as unknown as FakeEl).filter((c) => c.includes('dp-leaf ')).length;
    expect([0, 1, 2, 3, 4].map(leaves)).toEqual([2, 3, 5, 4, 4]);
    expect(has('desk-plant', 'dp-leaf')).toBe(true);
    expect(leaves(1)).toBe(classes(deskIcon('desk-plant') as unknown as FakeEl).filter((c) => c.includes('dp-leaf ')).length);
    const bloom = (stage: number): boolean => classes(deskPlantIcon(stage) as unknown as FakeEl).some((c) => c.includes('dp-bloom'));
    expect([0, 1, 2, 3, 4].map(bloom)).toEqual([false, false, false, true, true]);
    expect((deskPlantIcon(4) as unknown as FakeEl).getAttribute('data-desk')).toBe('desk-plant');
  });
});

describe('labIcon', () => {
  it('実験室の回路の絵は飾りの id には入らず、別に作れる', () => {
    const svg = labIcon() as unknown as FakeEl;
    expect(svg.tagName).toBe('svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 40 40');
    expect(svg.children.length).toBeGreaterThan(2);
    expect(DESK_ICON_IDS).not.toContain(svg.getAttribute('data-desk'));
  });
});

describe('shopIcon', () => {
  it('店先の絵は飾りの id には入らず、別に作れる', () => {
    const svg = shopIcon() as unknown as FakeEl;
    expect(svg.getAttribute('viewBox')).toBe('0 0 40 40');
    expect(svg.children.length).toBeGreaterThan(2);
    expect(DESK_ICON_IDS).not.toContain(svg.getAttribute('data-desk'));
  });
});

describe('speakerIcon', () => {
  it('鳴る・消すで別の絵になり、飾りの id には入らない', () => {
    const on = speakerIcon(false) as unknown as FakeEl;
    const off = speakerIcon(true) as unknown as FakeEl;
    expect([on, off].map((svg) => svg.getAttribute('data-desk'))).toEqual(['speaker-on', 'speaker-off']);
    const cross = (svg: FakeEl): boolean => svg.children.some((c) => (c.getAttribute('class') ?? '').includes('di-cross'));
    expect([cross(on), cross(off)]).toEqual([false, true]);
    expect(DESK_ICON_IDS).not.toContain('speaker-on');
  });
});

describe('headerIcon', () => {
  it('電卓・回路例・回路・設定は別々の絵で、飾りの id には入らない', () => {
    const svgs = (['calc', 'examples', 'files', 'settings'] as const).map((n) => headerIcon(n) as unknown as FakeEl);
    const ids = svgs.map((svg) => svg.getAttribute('data-desk'));
    expect(ids).toEqual(['header-calc', 'header-examples', 'header-files', 'header-settings']);
    for (const svg of svgs) expect(svg.children.length).toBeGreaterThan(1);
    for (const id of ids) expect(DESK_ICON_IDS).not.toContain(id);
  });
});
