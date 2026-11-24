import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { evaluateBoard } from '../stages/evaluate';
import { getStage } from '../stages';
import { simulate } from '../sim/transient';
import { CELL } from './board/geometry';
import { createAppStore, clearAll, gotoStage, pushBoard, redoBoard, undoBoard } from './state';
import {
  connectionPoints,
  distanceToSegment,
  hitConnection,
  hitWire,
  snapConnection,
  tryWire,
} from './wiring';
import { tryPlace } from './placement';

const stage2 = getStage(2);

describe('connectionPoints', () => {
  it('端子・マーカー・配線の端点を重複なく集める', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 3, y: 1, rot: 90 });
    b = addWire(b, { x: 3, y: 3 }, { x: 5, y: 3 }); // (3,3) は抵抗の端子と重なる
    const pts = connectionPoints(b, stage2.markers);
    const keys = pts.map((p) => `${p.x},${p.y}`).sort();
    expect(keys).toEqual(['3,1', '3,3', '3,5', '5,3']); // OUT(3,3) も重なる。GND(3,5)
  });

  it('固定部品の端子も接続点になる', () => {
    const b = addPart(EMPTY_BOARD, { type: 'ammeter', x: 1, y: 1, fixed: true });
    const keys = connectionPoints(b, []).map((p) => `${p.x},${p.y}`);
    expect(keys).toEqual(['1,1', '3,1']);
  });
});

describe('snapConnection / hitConnection', () => {
  const pts = [
    { x: 1, y: 1 },
    { x: 2, y: 1 },
  ];
  it('0.6 マス以内で最も近い接続点につなぐ。なければ null', () => {
    expect(snapConnection(pts, 1.3 * CELL, 1 * CELL)).toEqual({ x: 1, y: 1 });
    expect(snapConnection(pts, 1.7 * CELL, 1 * CELL)).toEqual({ x: 2, y: 1 });
    expect(snapConnection(pts, 1.5 * CELL, 1 * CELL + 0.7 * CELL)).toBeNull();
    expect(snapConnection(pts, 1 * CELL + 0.59 * CELL, 1 * CELL)).toEqual({ x: 2, y: 1 });
    expect(snapConnection(pts, 5 * CELL, 5 * CELL)).toBeNull();
  });

  it('始点の当たりは画面上 44 px 以上(縮小時はワールドで広がる)', () => {
    expect(hitConnection(pts, 1 * CELL + 20, 1 * CELL, 1)).toEqual({ x: 1, y: 1 });
    expect(hitConnection(pts, 1 * CELL + 30, 1 * CELL + 30, 1)).toBeNull();
    // 0.5 倍 → 半径 44 world px
    expect(hitConnection(pts, 1 * CELL, 1 * CELL - 40, 0.5)).toEqual({ x: 1, y: 1 });
  });
});

describe('tryWire', () => {
  const a = { x: 1, y: 1 };
  const b = { x: 3, y: 1 };
  it('配線を足す。同じ点・同じ 2 点(逆向きも)・盤面の外は null', () => {
    const next = tryWire(EMPTY_BOARD, stage2, a, b);
    expect(next?.wires).toHaveLength(1);
    expect(tryWire(EMPTY_BOARD, stage2, a, a)).toBeNull();
    expect(tryWire(next as BoardState, stage2, a, b)).toBeNull();
    expect(tryWire(next as BoardState, stage2, b, a)).toBeNull();
    expect(tryWire(EMPTY_BOARD, stage2, a, { x: 99, y: 1 })).toBeNull();
  });
});

describe('hitWire / distanceToSegment', () => {
  it('線分までの距離', () => {
    expect(distanceToSegment(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
    expect(distanceToSegment(-4, 3, 0, 0, 10, 0)).toBeCloseTo(5);
  });
  it('配線をタップで選べる', () => {
    const b = addWire(EMPTY_BOARD, { x: 1, y: 1 }, { x: 3, y: 1 });
    expect(hitWire(b, 2 * CELL, 1 * CELL + 10, 1)).toBe('w1');
    expect(hitWire(b, 2 * CELL, 1 * CELL + 40, 1)).toBeNull();
  });
});

describe('面 2 を部品の配置と配線だけで組む', () => {
  it('OUT が 3 V になる', () => {
    // 想定解と同じ部品の位置。配線は接続点から接続点への直線だけで足す(角の点は作れないので斜めを使う)
    let b: BoardState = withFixedParts(stage2.fixedParts, EMPTY_BOARD);
    const place = (type: 'battery' | 'resistor', x: number, y: number, value: number): void => {
      const placed = tryPlace(b, stage2, type, x, y);
      if (!placed) throw new Error('置けない');
      const last = placed.parts[placed.parts.length - 1];
      b = {
        ...placed,
        parts: placed.parts.map((p) => (p.id === last.id ? { ...p, rot: 90 as const, value } : p)),
      };
    };
    place('battery', 1, 1, 9);
    place('resistor', 3, 1, 20000);
    place('resistor', 3, 3, 10000);
    const wire = (from: { x: number; y: number }, to: { x: number; y: number }): void => {
      const next = tryWire(b, stage2, from, to);
      if (!next) throw new Error('配線できない');
      b = next;
    };
    wire({ x: 1, y: 1 }, { x: 3, y: 1 }); // 電池の + → 上の抵抗
    wire({ x: 1, y: 3 }, { x: 3, y: 5 }); // 電池の − → GND(斜め)
    const { netlist, markerNodes, probes } = boardToNetlist(b, stage2);
    const sim = simulate(netlist, { duration: stage2.durationS });
    const out = markerNodes.OUT;
    expect(probes[0]).toEqual({ kind: 'voltage', node: out });
    const v = sim.voltages[out];
    expect(v[v.length - 1]).toBeCloseTo(3, 3);
    // 同じ盤面を評価器にかけてもクリアになる
    expect(evaluateBoard(stage2, b).judge?.passed).toBe(true);
  });
});

describe('元に戻す・やり直す・全消去', () => {
  it('全消去しても固定部品は残り、元に戻せる', () => {
    const stage = getStage(3);
    expect(stage.fixedParts.length).toBeGreaterThan(0);
    const store = createAppStore();
    gotoStage(store, 3);
    const initial = store.getState().play?.history.present as BoardState;
    clearAll(store); // 何もないので履歴は増えない
    expect(store.getState().play?.history.past).toHaveLength(0);

    pushBoard(store, addWire(initial, { x: 1, y: 1 }, { x: 2, y: 1 }));
    pushBoard(store, addWire(store.getState().play?.history.present as BoardState, { x: 1, y: 2 }, { x: 2, y: 2 }));
    clearAll(store);
    const cleared = store.getState().play?.history.present as BoardState;
    expect(cleared.wires).toHaveLength(0);
    expect(cleared.parts.length).toBe(stage.fixedParts.length);
    expect(cleared.parts.every((p) => p.fixed)).toBe(true);

    undoBoard(store);
    expect(store.getState().play?.history.present.wires).toHaveLength(2);
    redoBoard(store);
    expect(store.getState().play?.history.present.wires).toHaveLength(0);
  });
});
