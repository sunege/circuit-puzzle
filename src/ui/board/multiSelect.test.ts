import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire, withFixedParts } from '../../board/model';
import { getStage } from '../../stages';
import { stageMarkers } from '../../stages/types';
import { connectedWires } from '../wiring';
import { CELL } from './geometry';
import { pruneSelection, rectFromPoints, removeSelection, selectInRect, selectionBounds, wiresAlong } from './multiSelect';

describe('selectInRect', () => {
  const board = (() => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 3, y: 3, rot: 0 });
    b = addPart(b, { type: 'resistor', x: 10, y: 3, rot: 0 });
    b = addWire(b, { x: 3, y: 5 }, { x: 5, y: 5 });
    b = addWire(b, { x: 5, y: 5 }, { x: 12, y: 5 });
    return b;
  })();

  it('完全に入った部品と配線だけを選ぶ', () => {
    const r = rectFromPoints({ x: 1 * CELL, y: 1 * CELL }, { x: 8 * CELL, y: 7 * CELL });
    const sel = selectInRect(board, r);
    expect(sel.parts).toEqual(['p1']);
    expect(sel.wires).toEqual(['w1']); // w2 は右にはみ出す
  });

  it('何も入らなければ空', () => {
    const sel = selectInRect(board, rectFromPoints({ x: 0, y: 0 }, { x: 10, y: 10 }));
    expect(sel).toEqual({ parts: [], wires: [] });
  });

  it('固定部品は選ばない', () => {
    const fixed = withFixedParts([{ id: 'f1', type: 'resistor', x: 3, y: 8, rot: 0, fixed: true }], board);
    const sel = selectInRect(fixed, rectFromPoints({ x: 0, y: 0 }, { x: 20 * CELL, y: 20 * CELL }));
    expect(sel.parts).toEqual(['p1', 'p2']);
  });

  it('まとめて消す・選んだものの外枠・消えた id の掃除', () => {
    const sel = { parts: ['p1'], wires: ['w1'] };
    const next = removeSelection(board, sel);
    expect(next.parts.map((p) => p.id)).toEqual(['p2']);
    expect(next.wires.map((w) => w.id)).toEqual(['w2']);
    expect(removeSelection(board, { parts: [], wires: [] })).toBe(board);
    expect(pruneSelection(next, sel)).toBeNull();
    expect(pruneSelection(board, sel)).toBe(sel);
    const b = selectionBounds(board, { parts: [], wires: ['w1'] });
    expect(b).toEqual({ x: 3 * CELL, y: 5 * CELL, w: 2 * CELL, h: 0 });
  });
});

describe('connectedWires', () => {
  it('端点が同じ点・端点が他の配線の途中にあるものをつなげる', () => {
    let b = addWire(EMPTY_BOARD, { x: 2, y: 2 }, { x: 6, y: 2 }); // w1
    b = addWire(b, { x: 4, y: 2 }, { x: 4, y: 5 }); // w2: 端点が w1 の途中
    b = addWire(b, { x: 4, y: 5 }, { x: 7, y: 5 }); // w3: w2 の端点と同じ点
    b = addWire(b, { x: 3, y: 0 }, { x: 3, y: 4 }); // w4: w1 と途中どうしで交差するだけ
    b = addWire(b, { x: 9, y: 9 }, { x: 10, y: 9 }); // w5: 離れている
    expect(connectedWires(b, [], 'w1')).toEqual(['w1', 'w2', 'w3']);
    expect(connectedWires(b, [], 'w3')).toEqual(['w1', 'w2', 'w3']);
    expect(connectedWires(b, [], 'w4')).toEqual(['w4']);
    expect(connectedWires(b, [], 'zz')).toEqual([]);
  });

  it('部品の端子は越えない', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 4, y: 4, rot: 0 }); // 端子 (4,4) と (6,4)
    b = addWire(b, { x: 2, y: 4 }, { x: 4, y: 4 });
    b = addWire(b, { x: 6, y: 4 }, { x: 8, y: 4 });
    expect(connectedWires(b, [], 'w1')).toEqual(['w1']);
  });

  it('GND レールの点は越えない', () => {
    const stage = getStage(2);
    const gy = stage.ground.y;
    let b = addWire(EMPTY_BOARD, { x: 2, y: gy - 3 }, { x: 2, y: gy });
    b = addWire(b, { x: 2, y: gy }, { x: 5, y: gy - 2 });
    expect(connectedWires(b, stageMarkers(stage), 'w1')).toEqual(['w1']);
    expect(connectedWires(b, [], 'w1')).toEqual(['w1', 'w2']);
  });

  it('面 2 の想定解: 抵抗・電池の端子で区切られたひとつながり', () => {
    const stage = getStage(2);
    const b = withFixedParts(stage.fixedParts, stage.reference);
    const markers = stageMarkers(stage);
    expect(connectedWires(b, markers, 'w1')).toEqual(['w1', 'w2']);
    expect(connectedWires(b, markers, 'w2')).toEqual(['w1', 'w2']);
    expect(connectedWires(b, markers, 'w3')).toEqual(['w3']);
    expect(connectedWires(b, markers, 'w4')).toEqual(['w4']);
  });
});

describe('wiresAlong', () => {
  it('なぞった線上の配線を、飛ばさずに全部拾う', () => {
    let b = addWire(EMPTY_BOARD, { x: 2, y: 0 }, { x: 2, y: 6 });
    b = addWire(b, { x: 5, y: 0 }, { x: 5, y: 6 });
    b = addWire(b, { x: 8, y: 0 }, { x: 8, y: 6 });
    const ids = wiresAlong(b, { x: 0, y: 3 * CELL }, { x: 10 * CELL, y: 3 * CELL }, 1);
    expect(ids).toEqual(['w1', 'w2', 'w3']);
    expect(wiresAlong(b, { x: 0, y: 8 * CELL }, { x: 10 * CELL, y: 8 * CELL }, 1)).toEqual([]);
  });
});
