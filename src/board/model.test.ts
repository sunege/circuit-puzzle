import { describe, expect, it } from 'vitest';
import {
  EMPTY_BOARD,
  addPart,
  bodyPositions,
  addWire,
  clearBoard,
  movePart,
  normalizeWires,
  removePart,
  removeWire,
  rotatePart,
  setPartType,
  setPartValue,
  terminalPositions,
  validateBoard,
  withFixedParts,
  type BoardConstraints,
  type BoardState,
  type PlacedPart,
  type Rot,
} from './model';

const EMPTY: BoardState = { parts: [], wires: [] };
const constraints: BoardConstraints = { cols: 10, rows: 8, limits: { battery: 1, resistor: 2 } };

describe('terminalPositions', () => {
  const at = (type: PlacedPart['type'], rot: Rot) => terminalPositions({ type, x: 5, y: 5, rot });
  it('抵抗の rot 0/90/180/270', () => {
    expect(at('resistor', 0)).toEqual([{ name: 'a', x: 5, y: 5 }, { name: 'b', x: 7, y: 5 }]);
    expect(at('resistor', 90)).toEqual([{ name: 'a', x: 5, y: 5 }, { name: 'b', x: 5, y: 7 }]);
    expect(at('resistor', 180)).toEqual([{ name: 'a', x: 5, y: 5 }, { name: 'b', x: 3, y: 5 }]);
    expect(at('resistor', 270)).toEqual([{ name: 'a', x: 5, y: 5 }, { name: 'b', x: 5, y: 3 }]);
  });
  it('spdt の 3 端子', () => {
    const pos = (rot: Rot) => at('spdt', rot).map((t) => [t.x, t.y]);
    expect(pos(0)).toEqual([[5, 5], [7, 4], [7, 6]]);
    expect(pos(90)).toEqual([[5, 5], [6, 7], [4, 7]]);
    expect(pos(180)).toEqual([[5, 5], [3, 6], [3, 4]]);
    expect(pos(270)).toEqual([[5, 5], [4, 3], [6, 3]]);
  });
  it('基準点が原点でも -0 が出ない', () => {
    const t = terminalPositions({ type: 'resistor', x: 0, y: 0, rot: 270 });
    expect(t[0]).toEqual({ name: 'a', x: 0, y: 0 });
  });
});

describe('bodyPositions', () => {
  it('2 端子は中央の 1 点、切替スイッチは 2 点。回転についてくる', () => {
    expect(bodyPositions({ type: 'resistor', x: 5, y: 5, rot: 0 })).toEqual([{ x: 6, y: 5 }]);
    expect(bodyPositions({ type: 'resistor', x: 5, y: 5, rot: 90 })).toEqual([{ x: 5, y: 6 }]);
    expect(bodyPositions({ type: 'spdt', x: 5, y: 5, rot: 0 })).toEqual([{ x: 6, y: 5 }, { x: 7, y: 5 }]);
    expect(bodyPositions({ type: 'spdt', x: 5, y: 5, rot: 270 })).toEqual([{ x: 5, y: 4 }, { x: 5, y: 3 }]);
  });
});

describe('編集操作', () => {
  it('addPart は id を連番で振り、既定値を入れる', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 1, y: 1 });
    b = addPart(b, { type: 'battery', x: 1, y: 3, value: 5 });
    expect(b.parts.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(b.parts[0].value).toBe(1000);
    expect(b.parts[1].value).toBe(5);
    b = removePart(b, 'p1');
    b = addPart(b, { type: 'diode', x: 0, y: 0 });
    expect(b.parts[b.parts.length - 1].id).toBe('p3'); // 最大値 + 1
    expect(b.parts[b.parts.length - 1].value).toBeUndefined();
  });
  it('addWire / removeWire と元の盤面の不変性', () => {
    const b0 = EMPTY;
    const b1 = addWire(b0, { x: 0, y: 0 }, { x: 2, y: 0 });
    const b2 = addWire(b1, { x: 2, y: 0 }, { x: 2, y: 2 });
    expect(b0.wires).toHaveLength(0);
    expect(b2.wires.map((w) => w.id)).toEqual(['w1', 'w2']);
    expect(removeWire(b2, 'w1').wires.map((w) => w.id)).toEqual(['w2']);
  });
  it('部品を動かすと端子の配線の端点が動き、他の配線は動かない', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 2, y: 2 }); // a(2,2) b(4,2)
    b = addWire(b, { x: 0, y: 2 }, { x: 2, y: 2 }); // w1: a についている
    b = addWire(b, { x: 4, y: 2 }, { x: 4, y: 5 }); // w2: b についている
    b = addWire(b, { x: 6, y: 0 }, { x: 6, y: 3 }); // w3: 無関係
    const moved = movePart(b, 'p1', 3, 4);
    expect(moved.parts[0]).toMatchObject({ x: 3, y: 4 });
    expect(moved.wires[0]).toMatchObject({ from: { x: 0, y: 2 }, to: { x: 3, y: 4 } });
    expect(moved.wires[1]).toMatchObject({ from: { x: 5, y: 4 }, to: { x: 4, y: 5 } });
    expect(moved.wires[2]).toEqual(b.wires[2]);
    expect(b.parts[0]).toMatchObject({ x: 2, y: 2 }); // 元は変わらない
  });
  it('回すと部品の中心を軸に回り、端子の配線の端点も動く', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 2, y: 2 }); // a(2,2) b(4,2)、中心 (3,2)
    b = addWire(b, { x: 4, y: 2 }, { x: 4, y: 0 }); // b 端子から
    const r = rotatePart(b, 'p1');
    expect(r.parts[0]).toMatchObject({ rot: 90, x: 3, y: 1 }); // a(3,1) b(3,3)
    expect(terminalPositions(r.parts[0])).toEqual([{ name: 'a', x: 3, y: 1 }, { name: 'b', x: 3, y: 3 }]);
    expect(r.wires[0].from).toEqual({ x: 3, y: 3 });
    expect(r.wires[0].to).toEqual({ x: 4, y: 0 });
    let again = r;
    for (let i = 0; i < 3; i++) again = rotatePart(again, 'p1');
    expect(again.parts[0]).toMatchObject({ rot: 0, x: 2, y: 2 }); // 4 回で元に戻る
    expect(again.wires[0].from).toEqual({ x: 4, y: 2 });
  });
  it('回しても中心(本体の点)は動かない。切替スイッチも同じ', () => {
    for (const type of ['resistor', 'spdt'] as const) {
      let b = addPart(EMPTY, { type, x: 5, y: 6 });
      const center = bodyPositions(b.parts[0])[0];
      for (let i = 0; i < 4; i++) {
        b = rotatePart(b, 'p1');
        expect(bodyPositions(b.parts[0])[0]).toEqual(center);
      }
      expect(b.parts[0]).toMatchObject({ x: 5, y: 6, rot: 0 });
    }
  });
  it('rotatePart に shift を渡すと、回した後の基準点がずれ、配線もついてくる', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 2, y: 2 });
    b = addWire(b, { x: 4, y: 2 }, { x: 4, y: 0 });
    const r = rotatePart(b, 'p1', { dx: -1, dy: 0 });
    expect(r.parts[0]).toMatchObject({ rot: 90, x: 2, y: 1 });
    expect(r.wires[0].from).toEqual({ x: 2, y: 3 });
  });
  it('removePart は配線を残す', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 2, y: 2 });
    b = addWire(b, { x: 0, y: 2 }, { x: 2, y: 2 });
    const r = removePart(b, 'p1');
    expect(r.parts).toHaveLength(0);
    expect(r.wires).toHaveLength(1);
  });
  it('setPartValue', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 0, y: 0 });
    b = addPart(b, { type: 'diode', x: 0, y: 2 });
    expect(setPartValue(b, 'p1', 4700).parts[0].value).toBe(4700);
    expect(setPartValue(b, 'p2', 5)).toBe(b); // 値を持たない部品
  });
});

describe('normalizeWires(T56)', () => {
  it('動かして長さ 0 になった配線は消える', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 2, y: 2 }); // a(2,2) b(4,2)
    b = addWire(b, { x: 2, y: 2 }, { x: 4, y: 3 }); // w1
    b = addWire(b, { x: 2, y: 2 }, { x: 4, y: 0 }); // w2
    const moved = movePart(b, 'p1', 4, 3); // a が (4,3) へ → w1 は長さ 0
    expect(moved.wires.map((w) => w.id)).toEqual(['w2']);
    expect(b.wires).toHaveLength(2);
  });
  it('回して同じ 2 点を結ぶ配線が 2 本になると 1 本(最初)だけ残る', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 2, y: 2 }); // a(2,2) b(4,2)
    b = addWire(b, { x: 4, y: 2 }, { x: 3, y: 1 }); // w1: b から
    b = addWire(b, { x: 3, y: 1 }, { x: 3, y: 3 }); // w2: 回した後の同じ 2 点(逆向き)
    const r = rotatePart(b, 'p1'); // a(3,1) b(3,3)
    expect(r.wires.map((w) => w.id)).toEqual(['w1']);
  });
  it('何も消さなければ同じ参照', () => {
    let b = addPart(EMPTY, { type: 'resistor', x: 2, y: 2 });
    b = addWire(b, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(normalizeWires(b)).toBe(b);
  });
});

describe('固定部品', () => {
  const fixed: PlacedPart = { id: 'f1', type: 'ammeter', x: 1, y: 1, rot: 0, fixed: true };
  const base = withFixedParts([fixed], addWire(addPart(EMPTY, { type: 'resistor', x: 3, y: 3 }), { x: 0, y: 0 }, { x: 1, y: 1 }));
  it('withFixedParts は重ねない', () => {
    expect(base.parts.map((p) => p.id)).toEqual(['f1', 'p1']);
    expect(withFixedParts([fixed], base)).toBe(base);
  });
  it('動かせない・回せない・消せない・値を変えられない', () => {
    expect(movePart(base, 'f1', 5, 5)).toBe(base);
    expect(rotatePart(base, 'f1')).toBe(base);
    expect(removePart(base, 'f1')).toBe(base);
    expect(setPartValue(base, 'f1', 3)).toBe(base);
  });
  it('clearBoard は固定部品だけ残す', () => {
    const c = clearBoard(base);
    expect(c.parts.map((p) => p.id)).toEqual(['f1']);
    expect(c.wires).toEqual([]);
  });
});

describe('validateBoard', () => {
  const good = (): BoardState => {
    let b = addPart(EMPTY, { type: 'battery', x: 0, y: 0, value: 9 });
    b = addPart(b, { type: 'resistor', x: 3, y: 0, value: 4700 });
    return addWire(b, { x: 2, y: 0 }, { x: 3, y: 0 });
  };
  it('正しい盤面は空配列', () => {
    expect(validateBoard(good(), constraints)).toEqual([]);
  });
  it('盤面の外の端子', () => {
    const b = addPart(good(), { type: 'resistor', x: 9, y: 0, value: 100 }); // b = (11,0)
    expect(validateBoard(b, constraints)).toHaveLength(1);
  });
  it('上限超え(固定部品は数えない)', () => {
    let b = addPart(good(), { type: 'battery', x: 0, y: 2, value: 9 });
    expect(validateBoard(b, constraints)).toHaveLength(1);
    b = withFixedParts([{ id: 'f1', type: 'battery', x: 0, y: 4, rot: 0, value: 3, fixed: true }], good());
    expect(validateBoard(b, constraints)).toEqual([]);
  });
  it('上限に書いていない種類は 0 個', () => {
    const b = addPart(good(), { type: 'diode', x: 0, y: 5 });
    expect(validateBoard(b, constraints)).toHaveLength(1);
  });
  it('許されない値', () => {
    const b = setPartValue(good(), 'p2', 4600);
    expect(validateBoard(b, constraints)).toHaveLength(1);
    const c = { ...constraints, allowedValues: { resistor: [1000, 2000] } };
    expect(validateBoard(good(), c)).toHaveLength(1);
    expect(validateBoard(setPartValue(good(), 'p2', 2000), c)).toEqual([]);
  });
  it('長さ 0 の配線と重複する配線', () => {
    let b = addWire(good(), { x: 5, y: 5 }, { x: 5, y: 5 });
    expect(validateBoard(b, constraints)).toHaveLength(1);
    b = addWire(good(), { x: 3, y: 0 }, { x: 2, y: 0 }); // 既存 w1 と逆向きで重複
    expect(validateBoard(b, constraints)).toHaveLength(1);
  });
});

describe('setPartType(T120)', () => {
  const base = (): ReturnType<typeof addPart> => {
    let b = addPart(EMPTY_BOARD, { type: 'npn', x: 3, y: 4, rot: 90 });
    b = addPart(b, { type: 'resistor', x: 6, y: 2, value: 1000 });
    b = addWire(b, { x: 3, y: 4 }, { x: 3, y: 1 });
    return b;
  };
  it('NPN → PNP: id・位置・向き・配線はそのまま、種類だけ変わる', () => {
    const b = base();
    const next = setPartType(b, 'p1', 'pnp');
    expect(next).not.toBe(b);
    expect(next.parts[0]).toEqual({ ...b.parts[0], type: 'pnp' });
    expect(next.wires).toBe(b.wires);
    expect(next.parts[1]).toBe(b.parts[1]);
  });
  it('違うまとまり・同じ種類・固定部品は元の盤面', () => {
    const b = base();
    expect(setPartType(b, 'p2', 'npn')).toBe(b);
    expect(setPartType(b, 'p1', 'npn')).toBe(b);
    expect(setPartType(b, 'p1', 'resistor')).toBe(b);
    const fixed = addPart(EMPTY_BOARD, { type: 'npn', x: 3, y: 4, fixed: true });
    expect(setPartType(fixed, 'p1', 'pnp')).toBe(fixed);
  });
});
