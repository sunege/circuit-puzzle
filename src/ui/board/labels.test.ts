import { describe, expect, it } from 'vitest';
import { getLessonStage } from '../../learn/stages';
import { getStage } from '../../stages';
import { LAB_STAGE } from '../../stages/lab';
import { addPart, withFixedParts } from '../../board/model';
import type { BoardState, Marker, PlacedPart } from '../../board/model';
import { CELL, partBox } from './geometry';
import { stageMarkers } from '../../stages/types';
import { LOCK_H, LOCK_W, MARKER_ICON_W, boardRect, calloutWidth, labelSize, layoutAnnotations, partLabelText, placeCallout, placeCalloutScored, sharedAnnotations } from './labels';
import type { LabelPlacement, Rect } from './labels';

const BASELINE_OVERLAPS = 9;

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
    const tag: Rect = { x0: pin.x + 10, y0: pin.y - 21, x1: pin.x + 10 + 8 + 3 * 8 + MARKER_ICON_W, y1: pin.y - 4 };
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

  it('高さを渡すと、その高さの吹き出しになる(任意の高さ)', () => {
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

  it('部品に label があれば、その文字に置き換わる(単元 742 の A 局・B 局)', () => {
    const stage = getLessonStage(742);
    const src = stage.fixedParts.find((p) => p.type === 'acSource');
    if (!src) throw new Error('742 に信号源がありません');
    expect(partLabelText(src)).toBe('A局・B局の信号');
    expect(partLabelText({ ...src, label: undefined })).toContain('AM');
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

// ---- T57: 盤の枠と部品の記号を避ける ----

const STAGE_IDS = Array.from({ length: 43 }, (_, i) => i + 1);

function stageCase(id: number): { board: BoardState; markers: Marker[]; bounds: Rect } {
  const stage = getStage(id);
  const board = withFixedParts(stage.fixedParts, stage.reference);
  return { board, markers: stageMarkers(stage), bounds: boardRect(stage.board.cols, stage.board.rows) };
}

function labelRect(l: LabelPlacement): Rect {
  const { w, h } = labelSize(l.text);
  const x0 = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
  return { x0, y0: l.y - h / 2, x1: x0 + w, y1: l.y + h / 2 };
}

const lockRect = (p: { x: number; y: number }): Rect => ({ x0: p.x - LOCK_W / 2, y0: p.y - LOCK_H / 2, x1: p.x + LOCK_W / 2, y1: p.y + LOCK_H / 2 });
const boxRect = (part: PlacedPart): Rect => {
  const b = partBox(part);
  return { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
};
const strictOverlap = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const within = (r: Rect, b: Rect): boolean => r.x0 >= b.x0 && r.y0 >= b.y0 && r.x1 <= b.x1 && r.y1 <= b.y1;

describe('枠と記号を避ける(T57)', () => {
  it('39 面すべてで、値の文字と鍵の印が盤の枠の内側に入る', () => {
    for (const id of STAGE_IDS) {
      const { board, markers, bounds } = stageCase(id);
      for (const [pid, ann] of layoutAnnotations(board, markers, bounds)) {
        if (ann.label) expect(within(labelRect(ann.label), bounds), `面 ${id} ${pid} の文字`).toBe(true);
        if (ann.lock) expect(within(lockRect(ann.lock), bounds), `面 ${id} ${pid} の鍵`).toBe(true);
      }
    }
  });

  it('値の文字と鍵の印は、39 面と実験室のどの部品でも重ならない(実験室の電池は盤の左端で、鍵を文字の外側に置く。T78)', () => {
    const cases = [...STAGE_IDS.map(stageCase), {
      board: withFixedParts(LAB_STAGE.fixedParts, { parts: [], wires: [] }),
      markers: stageMarkers(LAB_STAGE),
      bounds: boardRect(LAB_STAGE.board.cols, LAB_STAGE.board.rows),
    }];
    cases.forEach(({ board, markers, bounds }, i) => {
      for (const [pid, ann] of layoutAnnotations(board, markers, bounds)) {
        if (ann.label && ann.lock) expect(strictOverlap(labelRect(ann.label), lockRect(ann.lock)), `ケース ${i} ${pid}`).toBe(false);
      }
    });
  });

  it('面 10・20 の交流電源の文字は、どのダイオードの記号の枠とも重ならない', () => {
    for (const id of [10, 20]) {
      const { board, markers, bounds } = stageCase(id);
      const anns = layoutAnnotations(board, markers, bounds);
      const src = board.parts.find((p) => p.type === 'acSource');
      const label = src && anns.get(src.id)?.label;
      if (!label) throw new Error(`面 ${id} に信号源の文字がありません`);
      const r = labelRect(label);
      for (const p of board.parts.filter((q) => q.type === 'diode')) expect(strictOverlap(r, boxRect(p)), `面 ${id} ${p.id}`).toBe(false);
    }
  });

  it('ほかの部品の記号の枠に重なる文字の数は、変更前(BASELINE_OVERLAPS)より増えない', () => {
    let count = 0;
    for (const id of STAGE_IDS) {
      const { board, markers, bounds } = stageCase(id);
      for (const [pid, ann] of layoutAnnotations(board, markers, bounds)) {
        if (!ann.label) continue;
        const r = labelRect(ann.label);
        if (board.parts.some((p) => p.id !== pid && strictOverlap(r, boxRect(p)))) count++;
      }
    }
    expect(count).toBeLessThanOrEqual(BASELINE_OVERLAPS);
  });

  it('右端(x = 12)に置いた縦置き・横置きの抵抗の値の文字が枠の内側に入る', () => {
    const stage = getStage(1);
    const bounds = boardRect(13, 9);
    for (const [x, y, rot] of [[12, 2, 90], [12, 5, 270], [10, 3, 0], [11, 3, 0]] as const) {
      let board: BoardState = { parts: [], wires: [] };
      board = addPart(board, { type: 'resistor', x, y, rot, value: 4700 });
      const l = layoutAnnotations(board, [], bounds).get(board.parts[0].id)?.label;
      if (!l) throw new Error('文字がありません');
      expect(within(labelRect(l), bounds), `${x},${y},${rot}`).toBe(true);
    }
    expect(stage.id).toBe(1);
  });
});

describe('置き場の使い回し(T268)', () => {
  const stage = getStage(2);
  const board = withFixedParts(stage.fixedParts, stage.reference);
  const markers = stageMarkers(stage);
  const bounds = boardRect(stage.board.cols, stage.board.rows);
  const pins = [{ x: 3 * CELL, y: 2 * CELL }, { x: 6 * CELL, y: 3 * CELL }, { x: 9 * CELL, y: 2 * CELL }];

  it('taken を変えて続けて呼んでも、作り直した盤での答えと同じで、taken は残らない', () => {
    const takens: Rect[][] = [[], [{ x0: 40, y0: 30, x1: 120, y1: 60 }], [], [{ x0: 200, y0: 100, x1: 280, y1: 130 }]];
    const vis: Rect = { x0: 0, y0: 0, x1: 600, y1: 400 };
    for (const t of takens) {
      for (const pin of pins) {
        const fresh = structuredClone(board); // 別のオブジェクトなので覚えを使わない
        const want = placeCalloutScored(fresh, [...markers], pin, 60, [...t], vis, 20, bounds);
        expect(placeCalloutScored(board, markers, pin, 60, [...t], vis, 20, bounds)).toEqual(want);
      }
    }
    const t: Rect[] = [];
    placeCalloutScored(board, markers, pins[0], 60, t, undefined, 20, bounds);
    expect(t).toHaveLength(0);
  });

  it('値の文字の置き場は同じ入力なら同じ Map を返し、作り直した結果と同じ', () => {
    expect(sharedAnnotations(board, markers, bounds)).toBe(sharedAnnotations(board, markers, bounds));
    expect(sharedAnnotations(board, markers, bounds)).toEqual(layoutAnnotations(board, markers, bounds));
    expect(sharedAnnotations(board, markers)).toEqual(layoutAnnotations(board, markers));
  });

  it('部品を 1 個動かした新しい盤では、新しい置き場で答える', () => {
    const moved: BoardState = { ...board, parts: board.parts.map((p, i) => (i === 0 ? { ...p, x: p.x + 2 } : p)) };
    const before = [...sharedAnnotations(board, markers, bounds).entries()];
    expect([...sharedAnnotations(moved, markers, bounds).entries()]).toEqual([...layoutAnnotations(moved, markers, bounds).entries()]);
    expect([...sharedAnnotations(board, markers, bounds).entries()]).toEqual(before);
    for (const pin of pins) {
      expect(placeCalloutScored(moved, markers, pin, 60, [], undefined, 20, bounds)).toEqual(
        placeCalloutScored(structuredClone(moved), [...markers], pin, 60, [], undefined, 20, bounds),
      );
    }
  });
});
