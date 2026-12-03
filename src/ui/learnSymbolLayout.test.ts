import { describe, expect, it } from 'vitest';
import { PART_TYPES } from '../board/catalog';
import { PIN_SPECS, pinLabels, symbolBox, symbolFont, symbolScale, tileBox } from './learnSymbolLayout';
import type { Box } from './learnSymbolLayout';

const hit = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('回路記号の端子の名前', () => {
  for (const type of Object.keys(PIN_SPECS)) {
    it(`${type}: 名前どうし・記号の本体と重ならない`, () => {
      const t = type as (typeof PART_TYPES)[number];
      for (const count of [1, 3, 4]) {
        const font = symbolFont(count);
        const pins = pinLabels(t, font);
        expect(pins.length).toBe(PIN_SPECS[t]!.length);
        pins.forEach((p, i) => {
          pins.slice(i + 1).forEach((q) => expect(hit(p.box, q.box)).toBe(false));
          if (p.anchor === 'middle') {
            expect(p.box.y1).toBeLessThanOrEqual(symbolBox({ part: t, label: '' }).y0 + 12); // 矢印の手前(端子の上)
          } else {
            const body = symbolBox({ part: t, label: '' });
            expect(p.box.x1 <= body.x0 || p.box.x0 >= body.x1).toBe(true);
          }
        });
      }
    });
  }
  it('tileBox は名前を含む', () => {
    const box = tileBox({ part: 'npn', label: '', pins: true }, symbolFont(1));
    for (const p of pinLabels('npn', symbolFont(1))) {
      expect(box.x0).toBeLessThanOrEqual(p.box.x0);
      expect(box.x1).toBeGreaterThanOrEqual(p.box.x1);
    }
  });
  it('スマホ幅で 12 px 以上に見える', () => {
    for (const n of [1, 2, 3, 4]) expect(symbolFont(n) * symbolScale(n)).toBeGreaterThanOrEqual(12);
  });
});
