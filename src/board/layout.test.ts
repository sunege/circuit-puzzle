import { describe, expect, it } from 'vitest';
import {
  floatingEnds,
  junctionPoints,
  openTerminals,
  placementConflict,
  pointInfo,
  terminalJunctions,
  wireBlocked,
  wireGridPoints,
  wireInteriorPoints,
} from './layout';
import { addPart, addWire, EMPTY_BOARD, terminalPositions } from './model';
import type { BoardState } from './model';

const board = (...parts: Parameters<typeof addPart>[1][]): BoardState =>
  parts.reduce<BoardState>((b, p) => addPart(b, p), EMPTY_BOARD);

describe('wireGridPoints', () => {
  it('縦横の配線は線分上のすべての格子点', () => {
    expect(wireGridPoints({ from: { x: 1, y: 2 }, to: { x: 4, y: 2 } })).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
    expect(wireGridPoints({ from: { x: 3, y: 5 }, to: { x: 3, y: 3 } })).toHaveLength(3);
  });
  it('斜めの配線は、線分上にある格子点だけ', () => {
    expect(wireGridPoints({ from: { x: 0, y: 0 }, to: { x: 2, y: 2 } })).toHaveLength(3);
    expect(wireGridPoints({ from: { x: 0, y: 0 }, to: { x: 1, y: 2 } })).toHaveLength(2); // 途中に格子点なし
  });
});

describe('placementConflict', () => {
  const b = board({ type: 'resistor', x: 5, y: 5 }); // 端子 (5,5)(7,5)、本体 (6,5)

  it('本体 × 本体', () => {
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 5, rot: 0 })).not.toBeNull();
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 4, rot: 90 })).not.toBeNull(); // 本体 (5,5)... 端子と
  });
  it('本体 × 端子(どちらの向きも)', () => {
    expect(placementConflict(b, { type: 'resistor', x: 4, y: 5, rot: 0 })).not.toBeNull(); // 本体 (5,5) = 端子
    expect(placementConflict(b, { type: 'resistor', x: 6, y: 4, rot: 90 })).not.toBeNull(); // 端子 (6,5) = 本体
  });
  it('端子 × 端子は許す', () => {
    expect(placementConflict(b, { type: 'resistor', x: 7, y: 5, rot: 0 })).toBeNull();
    expect(placementConflict(b, { type: 'resistor', x: 7, y: 3, rot: 90 })).toBeNull(); // (7,3)-(7,5)
  });
  it('離れていれば重ならない。ignoreId で自分自身を外せる', () => {
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 7, rot: 0 })).toBeNull();
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 5, rot: 0 }, 'p1')).toBeNull();
  });
  it('切替スイッチの 2 つの本体の点', () => {
    const s = board({ type: 'spdt', x: 2, y: 2 }); // 本体 (3,2)(4,2)、端子 (2,2)(4,1)(4,3)
    expect(placementConflict(s, { type: 'resistor', x: 3, y: 1, rot: 90 })).not.toBeNull(); // 端子 (3,2)
    expect(placementConflict(s, { type: 'resistor', x: 4, y: 0, rot: 90 })).not.toBeNull(); // 端子 (4,2) = 2 つ目の本体
    expect(placementConflict(s, { type: 'resistor', x: 3, y: 3, rot: 0 })).not.toBeNull(); // 本体 (4,3) = 端子 b
    expect(placementConflict(s, { type: 'resistor', x: 5, y: 1, rot: 90 })).toBeNull();
  });
  it('本体 × 配線(途中の点と端点)。端子の上を通るのは許す', () => {
    const w = addWire(EMPTY_BOARD, { x: 6, y: 2 }, { x: 6, y: 8 });
    expect(placementConflict(w, { type: 'resistor', x: 5, y: 5, rot: 0 })).not.toBeNull(); // 途中の (6,5)
    expect(placementConflict(w, { type: 'resistor', x: 5, y: 2, rot: 0 })).not.toBeNull(); // 端点 (6,2)
    expect(placementConflict(w, { type: 'resistor', x: 6, y: 5, rot: 0 })).toBeNull(); // 端子 (6,5) が線の上
  });
});

describe('terminalJunctions', () => {
  it('2 つ以上の端子が集まる点だけ', () => {
    const b = board({ type: 'resistor', x: 0, y: 0 }, { type: 'resistor', x: 2, y: 0 }, { type: 'resistor', x: 5, y: 5 });
    expect(terminalJunctions(b)).toEqual([{ x: 2, y: 0 }]);
  });
});

describe('wireInteriorPoints / wireBlocked', () => {
  it('途中の格子点だけ返す', () => {
    expect(wireInteriorPoints({ from: { x: 0, y: 0 }, to: { x: 3, y: 0 } })).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
    expect(wireInteriorPoints({ from: { x: 0, y: 0 }, to: { x: 1, y: 0 } })).toEqual([]);
  });
  it('部品の本体の点を通る・終わる線は作れない。端子は通ってよい', () => {
    const b = board({ type: 'resistor', x: 5, y: 5 }); // 端子 (5,5)(7,5)、本体 (6,5)
    expect(wireBlocked(b, { x: 4, y: 5 }, { x: 8, y: 5 })).toBe(true);
    expect(wireBlocked(b, { x: 6, y: 3 }, { x: 6, y: 5 })).toBe(true);
    expect(wireBlocked(b, { x: 5, y: 3 }, { x: 5, y: 5 })).toBe(false);
    expect(wireBlocked(b, { x: 4, y: 4 }, { x: 8, y: 4 })).toBe(false);
  });
});

describe('接続の●と浮いた端点', () => {
  const noMarkers: never[] = [];
  it('次数 = 端点の数 + 途中を通る数 × 2 + 端子の数 + マーカーの数', () => {
    let b = board({ type: 'resistor', x: 2, y: 2 }); // 端子 (2,2)(4,2)
    b = addWire(b, { x: 0, y: 2 }, { x: 4, y: 2 }); // (2,2) は途中、(4,2) は端点
    const info = pointInfo(b, [{ label: 'GND', x: 4, y: 2 }]);
    expect(info.get('2,2')?.degree).toBe(3); // 端子 1 + 途中 2
    expect(info.get('4,2')?.degree).toBe(3); // 端子 1 + 端点 1 + マーカー 1
    expect(info.get('0,2')?.degree).toBe(1);
  });
  it('配線の端が他の配線の途中に来ると●(次数 3)。2 本の配線の端点どうしだけなら●なし', () => {
    let b = addWire(board(), { x: 0, y: 0 }, { x: 4, y: 0 });
    b = addWire(b, { x: 2, y: 0 }, { x: 2, y: 2 });
    expect(junctionPoints(b, noMarkers)).toEqual([{ x: 2, y: 0 }]);
    const corner = addWire(addWire(board(), { x: 0, y: 0 }, { x: 2, y: 0 }), { x: 2, y: 0 }, { x: 2, y: 2 });
    expect(junctionPoints(corner, noMarkers)).toEqual([]);
  });
  it('配線が途中どうしで十字に交わる点は●を出さない', () => {
    const b = addWire(addWire(board(), { x: 0, y: 2 }, { x: 4, y: 2 }), { x: 2, y: 0 }, { x: 2, y: 4 });
    expect(pointInfo(b, noMarkers).get('2,2')?.degree).toBe(4);
    expect(junctionPoints(b, noMarkers)).toEqual([]);
  });
  it('端子どうしが重なる点は●', () => {
    const b = board({ type: 'resistor', x: 0, y: 0 }, { type: 'resistor', x: 2, y: 0 });
    expect(junctionPoints(b, noMarkers)).toEqual([{ x: 2, y: 0 }]);
  });
  it('どこにもつながらない端点は浮いている', () => {
    const b = addWire(board({ type: 'resistor', x: 0, y: 0 }), { x: 2, y: 0 }, { x: 2, y: 3 });
    expect(floatingEnds(b, noMarkers)).toEqual([{ x: 2, y: 3 }]);
  });
});

describe('GND レール', () => {
  const rail = Array.from({ length: 13 }, (_, x) => ({ label: 'GND', x, y: 12, rail: true }));

  it('レールの点には、端子と配線の端点が集まっても●を描かない', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 3, y: 10, rot: 90 }); // 下の端子 (3,12)
    b = addPart(b, { type: 'resistor', x: 5, y: 10, rot: 90 });
    b = addWire(b, { x: 5, y: 12 }, { x: 3, y: 12 });
    b = addWire(b, { x: 1, y: 10 }, { x: 3, y: 12 });
    const keys = junctionPoints(b, rail).map((p) => `${p.x},${p.y}`);
    expect(keys.some((k) => k.endsWith(',12'))).toBe(false);
  });

  it('レールに乗った配線の端点は浮いていない', () => {
    const b = addWire(EMPTY_BOARD, { x: 4, y: 9 }, { x: 4, y: 12 });
    expect(floatingEnds(b, rail)).toEqual([{ x: 4, y: 9 }]);
  });

  it('groundY を渡すと、本体がその行に乗る位置は重なりの理由が出る(端子だけなら置ける)', () => {
    expect(placementConflict(EMPTY_BOARD, { type: 'resistor', x: 3, y: 12, rot: 0 }, undefined, 12)).toMatch(/GND レール/);
    expect(placementConflict(EMPTY_BOARD, { type: 'resistor', x: 3, y: 10, rot: 90 }, undefined, 12)).toBeNull();
    expect(placementConflict(EMPTY_BOARD, { type: 'resistor', x: 3, y: 12, rot: 0 })).toBeNull();
  });
});

describe('openTerminals', () => {
  it('1 本の抵抗だけなら 2 か所', () => {
    const b = board({ type: 'resistor', x: 2, y: 2 });
    expect(openTerminals(b, [])).toHaveLength(2);
  });
  it('両端を配線でつなぐと 0(配線の端点でも途中でも、マーカーでも)', () => {
    let b = board({ type: 'resistor', x: 2, y: 2 });
    const [a, c] = terminalPositions(b.parts[0]);
    b = addWire(b, a, { x: a.x, y: a.y + 2 });
    b = addWire(b, { x: c.x, y: c.y - 2 }, { x: c.x, y: c.y + 2 }); // 端子は途中を通る配線の上
    expect(openTerminals(b, [])).toHaveLength(0);
    expect(openTerminals(board({ type: 'resistor', x: 2, y: 2 }), [{ label: 'IN', x: a.x, y: a.y }, { label: 'OUT', x: c.x, y: c.y }])).toHaveLength(0);
  });
  it('端子どうしの共有は 0', () => {
    const b = board({ type: 'resistor', x: 2, y: 2 });
    const [, c] = terminalPositions(b.parts[0]);
    const b2 = addPart(b, { type: 'resistor', x: c.x, y: c.y });
    expect(openTerminals(b2, [])).toHaveLength(2); // 共有した 1 点はつながり、残りの両端が開く
    const [, c2] = terminalPositions(b2.parts[1]);
    const b3 = addWire(addWire(b2, terminalPositions(b2.parts[0])[0], { x: 0, y: 0 }), c2, { x: 0, y: 0 });
    expect(openTerminals(b3, [])).toHaveLength(0);
  });
});
