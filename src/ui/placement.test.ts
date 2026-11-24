import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { getStage } from '../stages';
import { CELL } from './board/geometry';
import {
  availableCount,
  defaultValueFor,
  hitPart,
  insideBoard,
  snapPlacement,
  trayTypes,
  tryMove,
  tryPlace,
  tryRotate,
} from './placement';

const stage2 = getStage(2);
const stage8 = getStage(8);

describe('availableCount / trayTypes', () => {
  it('上限から盤面上の数を引く。固定部品は数えない', () => {
    expect(availableCount(stage2, EMPTY_BOARD, 'resistor')).toBe(2);
    const one = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1 });
    expect(availableCount(stage2, one, 'resistor')).toBe(1);
    const fixed = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, fixed: true });
    expect(availableCount(stage2, fixed, 'resistor')).toBe(2);
    expect(availableCount(stage2, EMPTY_BOARD, 'capacitor')).toBe(0);
  });

  it('トレイには limits にある置ける部品だけが並ぶ', () => {
    expect(trayTypes(stage2)).toEqual(['battery', 'resistor']);
    expect(trayTypes(stage8)).toEqual(['diode']); // 交流電源は固定部品なので並ばない
  });
});

describe('defaultValueFor', () => {
  it('電池・抵抗は allowedValues の最初、なければ既定値', () => {
    const s1 = getStage(1);
    expect(defaultValueFor(s1, 'battery')).toBe(s1.allowedValues?.battery?.[0]);
    expect(defaultValueFor(stage2, 'resistor')).toBe(stage2.allowedValues?.resistor?.[0] ?? 1000);
    expect(defaultValueFor({ ...stage2, allowedValues: undefined }, 'resistor')).toBe(1000);
    expect(defaultValueFor({ ...stage2, allowedValues: undefined }, 'battery')).toBe(9);
    expect(defaultValueFor({ ...stage2, allowedValues: undefined }, 'capacitor')).toBe(1e-4);
    expect(defaultValueFor(stage2, 'diode')).toBeUndefined();
  });
});

describe('tryPlace', () => {
  it('上限まで置ける。3 本目は置けない', () => {
    let b: BoardState = EMPTY_BOARD;
    for (let i = 0; i < 2; i++) {
      const next = tryPlace(b, stage2, 'resistor', 1, 1 + i);
      expect(next).not.toBeNull();
      b = next ?? b;
    }
    expect(b.parts).toHaveLength(2);
    expect(tryPlace(b, stage2, 'resistor', 1, 4)).toBeNull();
  });

  it('値を持たない部品には value が付かない', () => {
    const b = tryPlace(EMPTY_BOARD, stage8, 'diode', 1, 1);
    expect(b?.parts[0]?.value).toBeUndefined();
  });

  it('端子が盤面の外に出る位置、置けない部品は置けない', () => {
    const { cols } = stage2.board;
    expect(tryPlace(EMPTY_BOARD, stage2, 'resistor', cols - 2, 1)).toBeNull(); // 右端は cols - 1
    expect(tryPlace(EMPTY_BOARD, stage2, 'resistor', -1, 1)).toBeNull();
    expect(tryPlace(EMPTY_BOARD, stage2, 'resistor', cols - 3, 1)).not.toBeNull();
    expect(tryPlace(EMPTY_BOARD, stage2, 'capacitor', 1, 1)).toBeNull(); // limits にない
    expect(tryPlace(EMPTY_BOARD, stage8, 'acSource', 1, 1)).toBeNull(); // 置けない種類
  });
});

describe('tryMove / tryRotate', () => {
  const placed = tryPlace(EMPTY_BOARD, stage2, 'resistor', 2, 2) ?? EMPTY_BOARD;
  const id = placed.parts[0].id;

  it('動かせる。盤面の外へは動かせない(null)', () => {
    expect(tryMove(placed, stage2, id, 3, 3)?.parts[0]).toMatchObject({ x: 3, y: 3 });
    expect(tryMove(placed, stage2, id, -1, 3)).toBeNull();
    expect(tryMove(placed, stage2, id, 2, 2)).toBe(placed); // 同じ位置は同じ盤面
  });

  it('回せる。回すと外に出るなら回らない(null)', () => {
    expect(tryRotate(placed, stage2, id)?.parts[0].rot).toBe(90);
    const edge = tryPlace(EMPTY_BOARD, stage2, 'resistor', 0, 2) ?? EMPTY_BOARD;
    const e1 = tryRotate(edge, stage2, edge.parts[0].id) ?? edge; // 90°: (0,2)-(0,4)
    expect(e1.parts[0].rot).toBe(90);
    const e2 = tryRotate(e1, stage2, edge.parts[0].id) ?? e1; // 180°: (0,2)-(-2,2) は外
    expect(tryRotate(e1, stage2, edge.parts[0].id)).toBeNull();
    expect(e2).toBe(e1);
  });

  it('固定部品は動かない・回らない', () => {
    const fixed = withFixedParts(stage8.fixedParts, EMPTY_BOARD);
    const fid = fixed.parts[0].id;
    expect(tryMove(fixed, stage8, fid, 1, 1)).toBeNull();
    expect(tryRotate(fixed, stage8, fid)).toBeNull();
  });
});

describe('snapPlacement / insideBoard', () => {
  it('部品の中央が点に来るように基準点を決める', () => {
    expect(snapPlacement(3 * CELL, 2 * CELL)).toEqual({ x: 2, y: 2 });
    expect(snapPlacement(3 * CELL + 15, 2 * CELL - 15)).toEqual({ x: 2, y: 2 });
    expect(snapPlacement(3 * CELL + 25, 2 * CELL + 25)).toEqual({ x: 3, y: 3 });
  });

  it('spdt は上下の端子も含めて判定する', () => {
    expect(insideBoard({ type: 'spdt', x: 0, y: 0, rot: 0 }, 7, 5)).toBe(false); // a が (2,-1)
    expect(insideBoard({ type: 'spdt', x: 0, y: 1, rot: 0 }, 7, 5)).toBe(true);
  });
});

describe('hitPart', () => {
  const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1 }); // 本体の中心 (2,1) = (80, 40)
  const id = b.parts[0].id;
  const c = { x: 2 * CELL, y: 1 * CELL };

  it('本体の中央は当たる。端子の位置は当たらない', () => {
    expect(hitPart(b, c.x, c.y, 1)).toBe(id);
    expect(hitPart(b, c.x + 20, c.y, 1)).toBe(id);
    expect(hitPart(b, c.x - CELL, c.y, 1)).toBeNull(); // 端子 a
    expect(hitPart(b, c.x + CELL, c.y, 1)).toBeNull(); // 端子 b
  });

  it('縦方向は画面上 44 px 以上の幅で当たる', () => {
    expect(hitPart(b, c.x, c.y + 21, 1)).toBe(id);
    expect(hitPart(b, c.x, c.y + 23, 1)).toBeNull();
    expect(hitPart(b, c.x, c.y + 40, 0.5)).toBe(id); // 縮小時は広がる
  });

  it('回転した部品は回転した向きに当たる', () => {
    const r = addPart(EMPTY_BOARD, { type: 'resistor', x: 3, y: 1, rot: 90 }); // (3,1)-(3,3)、中心 (3,2)
    expect(hitPart(r, 3 * CELL, 2 * CELL + 20, 1)).toBe(r.parts[0].id);
    expect(hitPart(r, 3 * CELL, 2 * CELL + 40, 1)).toBeNull();
  });

  it('固定部品は当たらない', () => {
    const f = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, fixed: true });
    expect(hitPart(f, c.x, c.y, 1)).toBeNull();
  });
});
