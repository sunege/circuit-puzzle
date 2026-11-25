import { describe, expect, it } from 'vitest';
import { CONFLICT_RAIL, placementConflict } from '../board/layout';
import { EMPTY_BOARD, addPart, addWire, bodyPositions, terminalPositions, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { getStage } from '../stages';
import { CELL } from './board/geometry';
import { buy, createInitialSave } from '../game/progress';
import {
  availabilityReason,
  availableCount,
  defaultValueFor,
  hitPart,
  insideBoard,
  moveCheck,
  placeCheck,
  rotateCheck,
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
    expect(trayTypes(stage2)).toEqual(['resistor']); // 面 2 の電池は固定部品
    expect(trayTypes(stage8)).toEqual(['diode']); // 交流電源は固定部品なので並ばない
  });
});

describe('availabilityReason', () => {
  const save = createInitialSave();
  const twoResistors = addPart(addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1 }), { type: 'resistor', x: 1, y: 4 });

  it('置けるうちは ok', () => {
    expect(availabilityReason(save, stage2, EMPTY_BOARD, 'resistor')).toBe('ok');
  });

  it('面 2: 抵抗を上限(2)まで置くと「この面の上限」。手持ちを買い足しても変わらない', () => {
    expect(availabilityReason(save, stage2, twoResistors, 'resistor')).toBe('stageLimit');
    const rich = buy({ ...save, coins: 100, stages: { 2: { cleared: true, stars: { clear: true, precision: false, cost: false } } } }, 'resistor:1000');
    expect(rich.inventory['resistor:1000']).toBe(3);
    expect(availabilityReason(rich, stage2, twoResistors, 'resistor')).toBe('stageLimit');
  });

  it('面 4: 上限(4)に届く前に手持ち(2)が尽きると「手持ち不足」。買うと ok に戻る', () => {
    const stage4 = getStage(4);
    const two = { ...save, inventory: { 'resistor:1000': 2 } };
    expect(availabilityReason(two, stage4, twoResistors, 'resistor')).toBe('inventory');
    const bought = buy({ ...two, coins: 100, stages: { 2: { cleared: true, stars: { clear: true, precision: false, cost: false } } } }, 'resistor:3000');
    expect(availabilityReason(bought, stage4, twoResistors, 'resistor')).toBe('ok');
  });

  it('その面で使わない種類は「この面の上限」(上限 0)', () => {
    expect(availabilityReason(save, stage2, EMPTY_BOARD, 'capacitor')).toBe('stageLimit');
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

  it('中心を軸に回せる', () => {
    const r = tryRotate(placed, stage2, id)?.parts[0]; // (2,2)-(4,2) の中心 (3,2)
    expect(r).toMatchObject({ rot: 90, x: 3, y: 1 });
  });

  it('右端の列に縦向きで置いた抵抗は、回すと盤の中へずれて横向きになる', () => {
    const { cols } = stage2.board;
    const b = addPart(EMPTY_BOARD, { type: 'resistor', x: cols - 1, y: 4, rot: 90 }); // (cols-1,4)-(cols-1,6)
    const r = tryRotate(b, stage2, b.parts[0].id)?.parts[0]; // 180° は x = cols-2..cols が外 → 左へずれる
    expect(r?.rot).toBe(180);
    expect(terminalPositions(r ?? b.parts[0]).map((t) => t.x).sort((a, c) => a - c)).toEqual([cols - 3, cols - 1]);
    expect(r && insideBoard(r, cols, stage2.board.rows)).toBe(true);
  });

  it('どこへずらしても置けなければ回らない(null)。理由は外か重なり', () => {
    const fixed = withFixedParts(stage8.fixedParts, EMPTY_BOARD);
    expect(rotateCheck(fixed, stage8, fixed.parts[0].id).ok).toBe(false); // 固定部品
    const tiny = { ...stage2, board: { ...stage2.board, cols: 3, rows: 1 } };
    const flat = addPart(EMPTY_BOARD, { type: 'resistor', x: 0, y: 0 });
    const out = rotateCheck(flat, tiny, 'p1');
    expect(out.ok ? '' : out.reason).toContain('盤面の外');
    const small = { ...stage2, board: { ...stage2.board, cols: 3, rows: 3 } };
    let a = addPart(EMPTY_BOARD, { type: 'resistor', x: 0, y: 1 });
    for (let x = 0; x < 3; x++) a = addWire(a, { x, y: 0 }, { x, y: 2 }); // 盤の全列に縦線
    expect(tryRotate(a, small, 'p1')).toBeNull(); // 回しても、ずらしても、本体が配線に乗るか外に出る
    const blocked = rotateCheck(a, small, 'p1');
    expect(blocked.ok ? '' : blocked.reason).toContain('重なり');
  });

  it('回した先がほかの部品と重なるときは、ずらして回す', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 2 }); // 本体 (3,2)
    b = addPart(b, { type: 'resistor', x: 3, y: 0 }); // 端子 (3,0)(5,0)、本体 (4,0)。回すと端子 (3,1)(3,3)
    const r = tryRotate(b, stage2, 'p1');
    expect(r?.parts[0]).toMatchObject({ rot: 90 });
    expect(placementConflict(r ?? b, r?.parts[0] ?? b.parts[0], 'p1')).toBeNull();
  });
  it('固定部品は動かない・回らない', () => {
    const fixed = withFixedParts(stage8.fixedParts, EMPTY_BOARD);
    const fid = fixed.parts[0].id;
    expect(tryMove(fixed, stage8, fid, 1, 1)).toBeNull();
    expect(tryRotate(fixed, stage8, fid)).toBeNull();
  });
});

describe('重なり', () => {
  const base = addPart(EMPTY_BOARD, { type: 'resistor', x: 5, y: 5 }); // 端子 (5,5)(7,5)、本体 (6,5)

  it('本体の上に別の部品を置けない。理由を返す', () => {
    expect(tryPlace(base, stage2, 'resistor', 5, 5)).toBeNull();
    expect(tryPlace(base, stage2, 'resistor', 6, 5)).toBeNull(); // 端子 (6,5) が本体と同じ
    expect(tryPlace(base, stage2, 'resistor', 4, 5)).toBeNull(); // 本体 (5,5) が端子と同じ
    const r = placeCheck(base, stage2, 'resistor', 5, 5);
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.reason).toContain('重なり');
  });

  it('端子どうしが同じ点に来る置き方は許す(つながる)', () => {
    expect(tryPlace(base, stage2, 'resistor', 7, 5)).not.toBeNull(); // 端子 (7,5) が共通
    expect(tryPlace(base, stage2, 'resistor', 7, 6, undefined)).not.toBeNull();
  });

  it('動かす・回すときも重なりは許されない', () => {
    const two = tryPlace(base, stage2, 'resistor', 5, 8) ?? base;
    const id = two.parts[1].id;
    expect(moveCheck(two, stage2, id, 5, 5).ok).toBe(false);
    expect(tryMove(two, stage2, id, 5, 7)).not.toBeNull();
    expect(tryMove(two, stage2, id, 9, 5)).not.toBeNull();
  });

  it('固定部品も重なりの相手に含める', () => {
    const f = withFixedParts(stage8.fixedParts, EMPTY_BOARD);
    const body = bodyPositions(f.parts[0])[0]; // 固定の交流電源の本体
    expect(tryPlace(f, stage8, 'diode', body.x - 1, body.y)).toBeNull(); // 置く部品の本体が重なる
    expect(tryPlace(f, stage8, 'diode', body.x - 2, body.y)).toBeNull(); // 端子が相手の本体に乗る
  });

  it('配線が本体の上を通る位置には置けない', () => {
    const w = addWire(EMPTY_BOARD, { x: 4, y: 3 }, { x: 4, y: 7 }); // x = 4 の縦線
    expect(tryPlace(w, stage2, 'resistor', 3, 5)).toBeNull(); // 本体 (4,5)
    expect(tryPlace(w, stage2, 'resistor', 2, 5)).not.toBeNull(); // 端子 (4,5) は配線の上でもよい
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

describe('GND レール', () => {
  it('レールの行に部品の本体を置こうとすると、理由が出て置けない', () => {
    const r = placeCheck(EMPTY_BOARD, stage2, 'resistor', 3, 12);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe(CONFLICT_RAIL);
  });

  it('端子をレールに置くのは許す(縦向きで下の端子がレール)', () => {
    const placed = placeCheck(EMPTY_BOARD, stage2, 'resistor', 3, 10);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    const id = placed.board.parts[0].id;
    const turned = rotateCheck(placed.board, stage2, id);
    expect(turned.ok).toBe(true);
    if (!turned.ok) return;
    const part = turned.board.parts[0];
    expect(bodyPositions(part).every((p) => p.y !== 12)).toBe(true);
    // 縦の部品をレールの上へ動かすと、端子だけがレールに乗る位置なら置ける
    const moved = moveCheck(turned.board, stage2, id, part.x, 10);
    expect(moved.ok).toBe(true);
    if (moved.ok) expect(terminalPositions(moved.board.parts[0]).some((t) => t.y === 12)).toBe(true);
  });

  it('レールの行へ横向きの部品を動かすと置けない', () => {
    const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 3, y: 8 });
    const r = moveCheck(b, stage2, b.parts[0].id, 3, 12);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe(CONFLICT_RAIL);
  });
});
