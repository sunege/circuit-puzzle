import { describe, expect, it } from 'vitest';
import { levelsLayout, wrapEm } from './levels';
import { figure } from './validate';
import type { LevelsFigure } from './types';
import ch1 from './data/chapter1.json';
import ch2 from './data/chapter2.json';
import ch3 from './data/chapter3.json';
import ch4 from './data/chapter4.json';
import ch6 from './data/chapter6.json';
import ch7 from './data/chapter7.json';
import ch8 from './data/chapter8.json';
import ch9 from './data/chapter9.json';
import ch10 from './data/chapter10.json';

function collect(x: unknown, out: LevelsFigure[]): LevelsFigure[] {
  if (Array.isArray(x)) x.forEach((v) => collect(v, out));
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (o.kind === 'levels' && Array.isArray(o.parts)) out.push(o as unknown as LevelsFigure);
    Object.values(o).forEach((v) => collect(v, out));
  }
  return out;
}
const all = collect([ch1, ch2, ch3, ch4, ch6, ch7, ch8, ch9, ch10], []);
const byCaption = (cap: string, v: number): LevelsFigure => {
  const f = all.find((g) => g.points.some((p) => p.v === v) && g.steps?.join().includes(cap));
  if (!f) throw new Error(cap);
  return f;
};

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const textW = (t: string, size: number): number => [...t].reduce((w, c) => w + (/[ -~]/.test(c) ? 0.55 : 1) * size, 0);

describe('高さの図の素子(parts)', () => {
  it('データの高さの図に parts が 25 枚ある', () => {
    expect(all.length).toBe(25);
  });
  it('validate: parts を読める。個数ちがい・知らない名前はエラー', () => {
    const fig = (parts: unknown): unknown => ({ kind: 'levels', points: [{ label: 'a', v: 1 }, { label: 'b', v: 0 }], steps: ['x'], parts });
    expect(() => figure(fig(['battery']), 'f')).not.toThrow();
    expect(() => figure(fig(['']), 'f')).not.toThrow();
    expect(() => figure(fig(['battery', 'battery']), 'f')).toThrow();
    expect(() => figure(fig(['capacitor']), 'f')).toThrow();
  });
  it('1-1 の電池は縦の線の真ん中で、+(a)が上', () => {
    const l = levelsLayout(byCaption('電池 1 個', 1.5));
    const k = l.links[0]!;
    expect(k.part?.type).toBe('battery');
    expect(k.part!.y).toBeCloseTo((k.y1 + k.y2) / 2);
    expect(k.part!.x).toBe(k.x);
    expect(k.part!.rot).toBe(90); // a(長い線 = +)が上
  });
  it('6-2 のツェナーはカソード(b)が上、LED・ダイオードはアノード(a)が上', () => {
    const z = levelsLayout(byCaption('ツェナーに 5.1 V', 5.1));
    expect(z.links[1]!.part).toMatchObject({ type: 'zener', rot: 270 });
    const d = levelsLayout(byCaption('ダイオードで 0.7 V', 4.3));
    expect(d.links[0]!.part).toMatchObject({ type: 'diode', rot: 90 });
    const led = levelsLayout(byCaption('LED に 2.1 V', 2.1));
    expect(led.links[1]!.part).toMatchObject({ type: 'led', rot: 90 });
  });
  it('短い間(5 V → 4.78 V)には記号を出さない。同じ高さの間にも出さない', () => {
    const f = all.find((g) => g.points.some((p) => p.v === 4.78))!;
    const l = levelsLayout(f);
    expect(l.links[0]!.part).toBeUndefined();
    expect(l.links[1]!.part).toBeDefined();
    const flat = levelsLayout({ kind: 'levels', points: [{ label: 'a', v: 5 }, { label: 'b', v: 5 }], steps: ['x'], parts: ['resistor'] });
    expect(flat.links[0]!.part).toBeUndefined();
  });
  it('倍率は 0.7 が基本で、短い間だけ 0.5 まで縮む', () => {
    for (const f of all) for (const k of levelsLayout(f).links) if (k.part) {
      expect(k.part.k).toBeLessThanOrEqual(0.7 + 1e-9);
      expect(k.part.k).toBeGreaterThanOrEqual(0.5 - 1e-9);
      expect(k.part.half * 2 + 8).toBeLessThanOrEqual(Math.abs(k.y2 - k.y1) + 1e-6);
    }
  });
  it('記号の箱が、steps の文字・段の値・名前・図の外と重ならない(25 枚)', () => {
    for (const f of all) {
      const l = levelsLayout(f);
      const others: Box[] = [];
      for (const s of l.steps) {
        const w = textW(s.value, 15);
        others.push({ x0: s.cx - w / 2, x1: s.cx + w / 2, y0: s.y - 9 - 13, y1: s.y - 9 + 3 });
        const lw = textW(s.label, 13);
        others.push({ x0: s.cx - lw / 2, x1: s.cx + lw / 2, y0: s.labelY - 11, y1: s.labelY + 3 });
      }
      for (const k of l.links) {
        const texts: Box[] = [];
        if (k.lines.length > 0) {
          const w = Math.max(...k.lines.map((t) => textW(t, 12))) + (k.arrow !== 'flat' ? 14 : 0);
          const x0 = k.anchor === 'start' ? k.textX : k.anchor === 'end' ? k.textX - w : k.textX - w / 2;
          const h = k.lines.length * 14;
          texts.push({ x0, x1: x0 + w, y0: k.textY - h / 2, y1: k.textY + h / 2 });
          expect(x0).toBeGreaterThanOrEqual(0);
          expect(x0 + w).toBeLessThanOrEqual(l.width + 0.5);
        }
        const p = k.part;
        if (!p) continue;
        const box: Box = { x0: p.x - p.left - 2, x1: p.x + p.right + 2, y0: p.y - p.half, y1: p.y + p.half }; // 左右に 2 px の余白
        for (const o of [...texts, ...others]) expect(overlap(box, o), `${f.steps?.join('/')}`).toBe(false);
        expect(box.x0).toBeGreaterThan(0);
        expect(box.x1).toBeLessThan(l.width);
      }
    }
  });
  it('折り返しの空きは記号の分だけ減る', () => {
    const f: LevelsFigure = { kind: 'levels', points: [{ label: 'a', v: 9 }, { label: 'b', v: 0 }], steps: ['あいうえおかきくけこさしすせそ'], parts: ['resistor'] };
    const withPart = levelsLayout(f).links[0]!;
    const without = levelsLayout({ ...f, parts: [''] }).links[0]!;
    expect(withPart.textX).toBeGreaterThan(without.textX);
    expect(wrapEm('あ').length).toBe(1);
  });
});
