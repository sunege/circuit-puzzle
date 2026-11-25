import { itemKey } from '../board/items';
import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { evaluateBoard } from '../stages/evaluate';
import { getStage } from '../stages';
import { netlistContextOf, stageMarkers } from '../stages/types';
import { simulate } from '../sim/transient';
import { CELL } from './board/geometry';
import { createAppStore, clearAll, gotoStage, pushBoard, redoBoard, undoBoard } from './state';
import {
  branchPoints,
  connectionPoints,
  distanceToSegment,
  hitConnection,
  hitWire,
  leadAxis,
  planWire,
  snapConnection,
  tryWire,
  tryWirePath,
  wireTarget,
} from './wiring';
import { pickTarget } from './hit';
import { tryPlace } from './placement';

const stage2 = getStage(2);

describe('connectionPoints', () => {
  it('端子・マーカー・配線の端点を重複なく集める', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 10, y: 4, rot: 90 });
    b = addWire(b, { x: 10, y: 6 }, { x: 8, y: 6 }); // (10,6) は抵抗の端子と重なる
    const pts = connectionPoints(b, stage2.markers);
    const keys = pts.map((p) => `${p.x},${p.y}`).sort();
    expect(keys).toEqual(['10,4', '10,6', '8,6']); // OUT(10,6) も重なる
  });

  it('GND レールの各点も接続点になる', () => {
    const keys = connectionPoints(EMPTY_BOARD, stageMarkers(stage2)).map((p) => `${p.x},${p.y}`);
    for (let x = 0; x < stage2.board.cols; x++) expect(keys).toContain(`${x},12`);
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
    // 想定解と同じ部品の位置。電池は面の固定部品((6,8) が +、(6,10) が −)。
    // 配線は接続点から接続点への直線だけで足す(角の点は作れないので斜めを使う)
    let b: BoardState = withFixedParts(stage2.fixedParts, EMPTY_BOARD);
    const place = (type: 'resistor', x: number, y: number, value: number): void => {
      const placed = tryPlace(b, stage2, itemKey(type, value), x, y);
      if (!placed) throw new Error('置けない');
      const last = placed.parts[placed.parts.length - 1];
      b = {
        ...placed,
        parts: placed.parts.map((p) => (p.id === last.id ? { ...p, rot: 90 as const, value } : p)),
      };
    };
    place('resistor', 10, 4, 20000);
    place('resistor', 10, 6, 10000);
    const wire = (from: { x: number; y: number }, to: { x: number; y: number }): void => {
      const next = tryWire(b, stage2, from, to);
      if (!next) throw new Error('配線できない');
      b = next;
    };
    wire({ x: 6, y: 8 }, { x: 10, y: 4 }); // 電池の + → 上の抵抗(斜め)
    wire({ x: 6, y: 10 }, { x: 3, y: 12 }); // 電池の − → GND レール(斜め)
    wire({ x: 10, y: 8 }, { x: 10, y: 12 }); // 下の抵抗 → GND レール
    const { netlist, markerNodes, probes } = boardToNetlist(b, netlistContextOf(stage2));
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

describe('配線の終点と L 字', () => {
  const pts = [{ x: 2, y: 2 }];
  it('0.6 マス以内の接続点を優先し、なければ最も近い格子点。盤の外は null', () => {
    expect(wireTarget(pts, 2.5 * CELL, 2 * CELL, 13, 13)).toEqual({ x: 2, y: 2 });
    expect(wireTarget(pts, 3.45 * CELL, 5.4 * CELL, 13, 13)).toEqual({ x: 3, y: 5 });
    expect(wireTarget(pts, -0.6 * CELL, 3 * CELL, 13, 13)).toBeNull();
    expect(wireTarget(pts, 12.4 * CELL, 3 * CELL, 13, 13)).toEqual({ x: 12, y: 3 });
    expect(wireTarget(pts, 12.6 * CELL, 3 * CELL, 13, 13)).toBeNull();
  });

  it('最初に 0.5 マス動いた向きで曲がり角が決まる', () => {
    expect(leadAxis(100, 100, 110, 105)).toBeNull();
    expect(leadAxis(100, 100, 125, 105)).toBe('h');
    expect(leadAxis(100, 100, 105, 125)).toBe('v');
    const from = { x: 1, y: 1 };
    const to = { x: 4, y: 3 };
    expect(planWire(from, to, 'h')).toEqual([
      { from, to: { x: 4, y: 1 } },
      { from: { x: 4, y: 1 }, to },
    ]);
    expect(planWire(from, to, 'v')).toEqual([
      { from, to: { x: 1, y: 3 } },
      { from: { x: 1, y: 3 }, to },
    ]);
    expect(planWire(from, { x: 4, y: 1 }, 'v')).toHaveLength(1); // 縦横どちらかが同じなら 1 本
    expect(planWire(from, from, 'h')).toEqual([]);
  });

  it('L 字の 2 本を足す。片方だけ重複ならもう片方だけ足す。両方重複・盤の外は null', () => {
    const from = { x: 1, y: 1 };
    const to = { x: 4, y: 3 };
    const l = tryWirePath(EMPTY_BOARD, stage2, from, to, 'h') as BoardState;
    expect(l.wires).toHaveLength(2);
    expect(tryWirePath(l, stage2, from, to, 'h')).toBeNull();
    const first = tryWirePath(EMPTY_BOARD, stage2, from, { x: 4, y: 1 }, 'h') as BoardState;
    const rest = tryWirePath(first, stage2, from, to, 'h') as BoardState;
    expect(rest.wires).toHaveLength(2); // 横の区間は重複なので縦だけ足した
    expect(tryWirePath(EMPTY_BOARD, stage2, from, { x: 99, y: 3 }, 'h')).toBeNull();
  });

  it('部品の本体の点を通る・終わる線は作れない', () => {
    const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 5, y: 5 }); // 本体 (6,5)
    expect(tryWirePath(b, stage2, { x: 3, y: 5 }, { x: 9, y: 5 }, 'h')).toBeNull();
    expect(tryWirePath(b, stage2, { x: 6, y: 2 }, { x: 6, y: 5 }, 'h')).toBeNull();
    // L 字の 2 本目だけが本体にぶつかる場合も、1 本も作らない
    expect(tryWirePath(b, stage2, { x: 3, y: 2 }, { x: 6, y: 6 }, 'v')).not.toBeNull();
    expect(tryWirePath(b, stage2, { x: 3, y: 2 }, { x: 6, y: 6 }, 'h')).toBeNull(); // 2 本目 (6,2)-(6,6) が (6,5) を通る
    expect(tryWirePath(b, stage2, { x: 3, y: 5 }, { x: 6, y: 8 }, 'h')).toBeNull();
    expect(tryWirePath(b, stage2, { x: 3, y: 5 }, { x: 6, y: 8 }, 'v')).not.toBeNull();
  });

  it('抵抗の端子から右上へ斜めにドラッグすると L 字の 2 本になり、1 回で元に戻る', () => {
    const store = createAppStore();
    gotoStage(store, 2);
    const start = store.getState().play?.history.present as BoardState;
    const withR = addPart(start, { type: 'resistor', x: 4, y: 6, value: 1000 }); // 端子 (4,6) (6,6)
    pushBoard(store, withR);
    const next = tryWirePath(withR, stage2, { x: 6, y: 6 }, { x: 8, y: 4 }, 'h') as BoardState;
    expect(next.wires).toHaveLength(2);
    pushBoard(store, next);
    expect(store.getState().play?.history.present.wires).toHaveLength(2);
    undoBoard(store);
    expect(store.getState().play?.history.present.wires).toHaveLength(0);
  });
});

describe('配線の途中からの分岐', () => {
  it('途中の格子点を、分岐の始点として拾える', () => {
    const b = addWire(EMPTY_BOARD, { x: 1, y: 1 }, { x: 5, y: 1 });
    expect(branchPoints(b)).toEqual([
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
    ]);
    const hit = pickTarget(b, [], 3 * CELL + 4, 1 * CELL + 6, 1, { selectedId: null, armed: false });
    expect(hit).toEqual({ kind: 'wire', id: 'w1', branch: { x: 3, y: 1 } });
    // 何もない格子点は始点にならない(パン)
    expect(pickTarget(b, [], 3 * CELL, 3 * CELL, 1, { selectedId: null, armed: false })).toEqual({ kind: 'none' });
  });

  it('分岐の配線は元の配線とつながる', () => {
    // 抵抗 R(a (2,2) b (4,2))。横線 (0,2)-(2,2)、その途中 (1,2) から下へ分岐して GND (1,4)
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 2, value: 1000 });
    b = tryWirePath(b, stage2, { x: 0, y: 2 }, { x: 2, y: 2 }, 'h') as BoardState;
    b = tryWirePath(b, stage2, { x: 1, y: 2 }, { x: 1, y: 4 }, 'v') as BoardState;
    const ctx = { markers: [{ label: 'GND', x: 1, y: 4 }], probes: [] };
    const r = boardToNetlist(b, ctx).netlist.elements[0];
    if (r.kind !== 'resistor') throw new Error('unexpected');
    expect(r.a).toBe(0); // 分岐の先の GND と、(2,2) の端子がつながっている
  });
});

describe('面 7 の想定解を斜めの線なしで組む', () => {
  it('空いた角を経由する L 字で、想定解と同じ回路になりクリアする', () => {
    const stage7 = getStage(7);
    let b: BoardState = withFixedParts(stage7.fixedParts, { parts: stage7.reference.parts.map((p) => ({ ...p })), wires: [] });
    const go = (from: { x: number; y: number }, to: { x: number; y: number }, axis: 'h' | 'v'): void => {
      const next = tryWirePath(b, stage7, from, to, axis);
      if (!next) throw new Error(`配線できない ${from.x},${from.y} → ${to.x},${to.y}`);
      b = next;
    };
    go({ x: 6, y: 8 }, { x: 9, y: 3 }, 'v'); // 角 (6,3)
    go({ x: 6, y: 10 }, { x: 6, y: 12 }, 'v');
    go({ x: 11, y: 3 }, { x: 12, y: 12 }, 'h'); // 角 (12,3)
    go({ x: 10, y: 9 }, { x: 10, y: 12 }, 'v');
    expect(b.wires.every((w) => w.from.x === w.to.x || w.from.y === w.to.y)).toBe(true);
    expect(b.wires).toHaveLength(stage7.reference.wires.length);
    expect(evaluateBoard(stage7, b).judge?.passed).toBe(true);
  });
});
