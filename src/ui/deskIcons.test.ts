import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DESK_GOODS, DESK_KITS } from './deskModel';
import { DESK_ICON_IDS, deskIcon, deskKitIcon } from './deskIcons';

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
