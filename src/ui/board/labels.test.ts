import { describe, expect, it } from 'vitest';
import { getStage } from '../../stages';
import { withFixedParts } from '../../board/model';
import { CELL } from './geometry';
import { stageMarkers } from '../../stages/types';
import { calloutWidth, labelSize, layoutAnnotations, partLabelText, placeCallout } from './labels';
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

describe('信号源の文字(T43)', () => {
  it('面 8 の交流電源に種類と大きさの文字が付く', () => {
    const stage = getStage(8);
    const board = withFixedParts(stage.fixedParts, stage.reference);
    const anns = layoutAnnotations(board, stageMarkers(stage));
    const src = board.parts.find((p) => p.type === 'acSource');
    if (!src) throw new Error('面 8 に信号源がありません');
    const label = anns.get(src.id)?.label;
    expect(label?.text).toBe('交流 ±5 V・10 Hz');
    expect(partLabelText(src)).toBe('交流 ±5 V・10 Hz');
  });

  it('文字の大きさは全角を広く数え、行の数で高くなる', () => {
    const one = labelSize('10 kΩ');
    const wide = labelSize('方形波');
    const two = labelSize('混ざった波 ±5 V・10 Hz\n＋ ±1 V・200 Hz');
    expect(wide.w).toBeGreaterThan(labelSize('abc').w);
    expect(two.h).toBeGreaterThan(one.h);
    expect(two.w).toBe(labelSize('混ざった波 ±5 V・10 Hz').w);
  });
});
