import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORLDS } from '../stages/worlds';
import { worldIcon } from './worldIcons';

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

describe('worldIcon(T371)', () => {
  const icon = (id: number): FakeEl => worldIcon(id) as unknown as FakeEl;
  it('全部のワールドに、中身のある 40×40 の絵がある', () => {
    for (const w of WORLDS) {
      expect(icon(w.id).getAttribute('viewBox')).toBe('0 0 40 40');
      expect(icon(w.id).children.length).toBeGreaterThan(1);
    }
  });
  it('絵はワールドごとに別。12 は机のシンセのキットと同じ絵', () => {
    const names = WORLDS.map((w) => icon(w.id).getAttribute('data-desk'));
    expect(new Set(names).size).toBe(WORLDS.length);
    expect(icon(12).getAttribute('data-desk')).toBe('desk-synth');
  });
  it('知らない id は例外', () => {
    expect(() => worldIcon(0)).toThrow();
    expect(() => worldIcon(WORLDS.length + 1)).toThrow();
  });
});
