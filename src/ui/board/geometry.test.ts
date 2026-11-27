import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire } from '../../board/model';
import { allStages } from '../../stages';
import { stageMarkers } from '../../stages/types';
import { withFixedParts } from '../../board/model';
import { MARKER_ICON_W, boardRect, layoutAnnotations, labelSize, markerTagRect, railSymbolAt } from './labels';
import { CELL, FIT_MIN_CELLS, boardBounds, contentBounds } from './geometry';

const inside = (r: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  r.x >= b.x - 1e-9 && r.y >= b.y - 1e-9 && r.x + r.w <= b.x + b.w + 1e-9 && r.y + r.h <= b.y + b.h + 1e-9;

describe('contentBounds', () => {
  const whole = boardBounds(13, 13);

  it('何もなければ盤面全体', () => {
    expect(contentBounds(EMPTY_BOARD, [], 13, 13)).toEqual(whole);
  });

  it('小さい回路は最小 7×7 マスで、回路の中心が中心になる', () => {
    const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 5, y: 6 }); // 端子 (5,6) と (7,6)
    const r = contentBounds(b, [], 13, 13);
    expect(r.w).toBeCloseTo(FIT_MIN_CELLS * CELL);
    expect(r.h).toBeCloseTo(FIT_MIN_CELLS * CELL);
    expect(r.x + r.w / 2).toBeCloseTo(6 * CELL);
    expect(Math.abs(r.y + r.h / 2 - 6 * CELL)).toBeLessThan(CELL); // 値の文字の分だけ縦にずれてよい
  });

  it('大きい回路は 1.5 マスの余白を足す', () => {
    const markers = [
      { label: 'OUT', x: 2, y: 2 },
      { label: 'GND', x: 9, y: 11 },
    ];
    const r = contentBounds(EMPTY_BOARD, markers, 13, 13);
    expect(r.x).toBeCloseTo(0.5 * CELL);
    expect(r.y).toBeCloseTo(0.5 * CELL - 21); // OUT のタグ(点の 21 px 上)の分だけ上へ広がる
    expect(r.x + r.w).toBeCloseTo(9 * CELL + 10 + (8 + 3 * 8 + MARKER_ICON_W) + 1.5 * CELL); // GND のタグ(文字と印。T88)の右端 + 余白
    expect(r.y + r.h).toBeCloseTo(12.5 * CELL);
  });

  it('配線の端点も含める', () => {
    const b = addWire(EMPTY_BOARD, { x: 1, y: 1 }, { x: 11, y: 1 });
    const r = contentBounds(b, [], 13, 13);
    expect(r.x).toBeLessThanOrEqual(1 * CELL - 1.5 * CELL + 1e-9);
    expect(r.x + r.w).toBeGreaterThanOrEqual(11 * CELL + 1.5 * CELL - 1e-9);
  });

  it('盤の端に寄った回路でも盤の内側に収まり、大きさは保たれる', () => {
    const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 0, y: 0 });
    const r = contentBounds(b, [], 13, 13);
    expect(inside(r, whole)).toBe(true);
    expect(r.w).toBeCloseTo(FIT_MIN_CELLS * CELL);
    expect(r.h).toBeCloseTo(FIT_MIN_CELLS * CELL);
  });

  it('盤より大きくなるときは盤全体に縮める', () => {
    const markers = [
      { label: 'OUT', x: 0, y: 0 },
      { label: 'GND', x: 12, y: 12 },
    ];
    expect(contentBounds(EMPTY_BOARD, markers, 13, 13)).toEqual(whole);
  });

  it('GND レールの点は y だけを範囲に含め、x は回路の範囲のまま', () => {
    const rail = Array.from({ length: 13 }, (_, x) => ({ label: 'GND', x, y: 12, rail: true }));
    const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 5, y: 4, rot: 90 }); // (5,4)-(5,6)
    const r = contentBounds(b, rail, 13, 13);
    const withoutRail = contentBounds(b, [], 13, 13);
    expect(r.x).toBeCloseTo(withoutRail.x);
    expect(r.w).toBeCloseTo(withoutRail.w);
    expect(r.y + r.h).toBeGreaterThanOrEqual(12 * CELL);
    expect(r.y).toBeLessThanOrEqual(4 * CELL - CELL);
  });

  it('全 10 面の初期表示は、回路の外側に 1 マス以上の空きがあり、盤に収まる', () => {
    for (const stage of allStages()) {
      const board = withFixedParts(stage.fixedParts, EMPTY_BOARD);
      const full = withFixedParts(stage.fixedParts, stage.reference);
      for (const b of [board, full]) {
        const r = contentBounds(b, stageMarkers(stage), stage.board.cols, stage.board.rows);
        expect(inside(r, boardBounds(stage.board.cols, stage.board.rows))).toBe(true);
        // GND レールの行も入る(盤の端なので余白は盤の余白まで)
        expect(r.y + r.h - stage.ground.y * CELL).toBeGreaterThanOrEqual(CELL * 0.75);
        for (const m of stage.markers) {
          expect(m.x * CELL - r.x).toBeGreaterThanOrEqual(CELL);
          expect(m.y * CELL - r.y).toBeGreaterThanOrEqual(CELL);
          expect(r.x + r.w - m.x * CELL).toBeGreaterThanOrEqual(CELL);
          expect(r.y + r.h - m.y * CELL).toBeGreaterThanOrEqual(CELL);
        }
      }
    }
  });

  it('面 1〜30 の想定解の値の文字・タグを含む', () => {
    for (const stage of allStages()) {
      const markers = stageMarkers(stage);
      const full = withFixedParts(stage.fixedParts, stage.reference);
      const r = contentBounds(full, markers, stage.board.cols, stage.board.rows);
      const has = (x0: number, y0: number, x1: number, y1: number): boolean =>
        x0 >= r.x - 1e-9 && y0 >= r.y - 1e-9 && x1 <= r.x + r.w + 1e-9 && y1 <= r.y + r.h + 1e-9;
      for (const a of layoutAnnotations(full, markers, boardRect(stage.board.cols, stage.board.rows)).values()) {
        if (!a.label) continue;
        const { w, h } = labelSize(a.label.text);
        const x0 = a.label.anchor === 'start' ? a.label.x : a.label.anchor === 'end' ? a.label.x - w : a.label.x - w / 2;
        expect(has(x0, a.label.y - h / 2, x0 + w, a.label.y + h / 2), `面 ${stage.id} の文字`).toBe(true);
      }
      for (const m of markers) {
        if (m.rail) continue;
        const t = markerTagRect(m, markers);
        expect(has(t.x0, t.y0, t.x1, t.y1), `面 ${stage.id} のタグ ${m.label}`).toBe(true);
      }
    }
  });

  it('面 1 の空の盤の範囲は、GND の記号より左まで届く', () => {
    const stage = allStages()[0];
    const markers = stageMarkers(stage);
    const board = withFixedParts(stage.fixedParts, EMPTY_BOARD);
    const r = contentBounds(board, markers, stage.board.cols, stage.board.rows);
    const sym = railSymbolAt(markers.filter((m) => m.rail));
    expect(sym).not.toBeNull();
    expect(r.x).toBeLessThanOrEqual((sym?.x ?? 0) - 12);
    expect(r.x).toBeCloseTo(boardBounds(stage.board.cols, stage.board.rows).x);
  });
});
