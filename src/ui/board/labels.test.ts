import { describe, expect, it } from 'vitest';
import { getStage } from '../../stages';
import { withFixedParts } from '../../board/model';
import { CELL } from './geometry';
import { calloutWidth, placeCallout } from './labels';
import type { Rect } from './labels';

const touches = (r: Rect, x: number, y: number): boolean => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

describe('placeCallout', () => {
  it('面 2 の OUT の吹き出しは、OUT のタグ・配線・他の部品の端子に重ならない', () => {
    const stage = getStage(2);
    const board = withFixedParts(stage.fixedParts, stage.reference);
    const out = stage.markers.find((m) => m.label === 'OUT');
    if (!out) throw new Error('OUT がない');
    const pin = { x: out.x * CELL, y: out.y * CELL };
    const r = placeCallout(board, stage.markers, pin, calloutWidth('3.00 V'));
    expect(r.x1 - r.x0).toBe(calloutWidth('3.00 V'));
    expect(touches(r, pin.x, pin.y)).toBe(false); // ピン自身には重ならない
    // OUT のタグ(ピンの右上)
    const tag: Rect = { x0: pin.x + 10, y0: pin.y - 21, x1: pin.x + 10 + 8 + 3 * 8, y1: pin.y - 4 };
    const overlaps = r.x0 < tag.x1 && r.x1 > tag.x0 && r.y0 < tag.y1 && r.y1 > tag.y0;
    expect(overlaps).toBe(false);
    // 配線の端点・部品の端子の格子点
    for (const p of board.parts) {
      for (const [x, y] of [[p.x, p.y]]) expect(touches(r, x * CELL, y * CELL)).toBe(false);
    }
  });

  it('すでに置いた吹き出しとは重ならない', () => {
    const board = { parts: [], wires: [] };
    const w = calloutWidth('3.00 V');
    const pin = { x: 200, y: 200 };
    const first = placeCallout(board, [], pin, w);
    const second = placeCallout(board, [], pin, w, [first]);
    const overlaps = first.x0 < second.x1 && first.x1 > second.x0 && first.y0 < second.y1 && first.y1 > second.y0;
    expect(overlaps).toBe(false);
  });

  it('高さを渡すと、その高さの吹き出しになる(ミニ波形つき)', () => {
    const board = { parts: [], wires: [] };
    const r = placeCallout(board, [], { x: 200, y: 200 }, 116, [], undefined, 56);
    expect(r.x1 - r.x0).toBe(116);
    expect(r.y1 - r.y0).toBe(56);
    expect(touches(r, 200, 200)).toBe(false);
  });
});
