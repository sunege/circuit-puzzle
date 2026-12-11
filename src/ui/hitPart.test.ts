import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD, terminalPositions } from '../board/model';
import type { PartType } from '../board/model';
import { CELL } from './board/geometry';
import { pickTarget } from './hit';
import { hitPart } from './placement';

// 2 端子でない部品の当たりは、見た目(選択の枠)に合わせる(T204)

function one(type: PartType, rot: 0 | 90 | 180 | 270 = 0) {
  const b = addPart(EMPTY_BOARD, { type, x: 4, y: 4, rot });
  return { b, id: b.parts[0].id };
}
/** 局所のマス座標(回す前)をワールド px にする。 */
function at(rot: number, lx: number, ly: number): [number, number] {
  const r = (rot * Math.PI) / 180;
  const x = lx * CELL, y = ly * CELL;
  return [4 * CELL + Math.round(x * Math.cos(r) - y * Math.sin(r)), 4 * CELL + Math.round(x * Math.sin(r) + y * Math.cos(r))];
}

describe('hitPart: 大きい部品', () => {
  it('オペアンプは三角形の右寄り・上寄りでも当たる', () => {
    const { b, id } = one('opamp');
    expect(hitPart(b, ...at(0, 2.5, 0), 1)).toBe(id);
    expect(hitPart(b, ...at(0, 1, -0.7), 1)).toBe(id);
    expect(hitPart(b, ...at(0, 1, 0.7), 1)).toBe(id);
    expect(hitPart(b, ...at(0, 5, 0), 1)).toBeNull();
  });
  it('回した(rot 90)オペアンプでも当たる', () => {
    const { b, id } = one('opamp', 90);
    expect(hitPart(b, ...at(90, 2.5, 0), 1)).toBe(id);
    expect(hitPart(b, ...at(90, 1, -0.7), 1)).toBe(id);
  });
  it('ゲート・トランジスタ・可変抵抗も本体の中で当たる', () => {
    for (const t of ['gateAnd', 'npn', 'pot', 'transformer'] as PartType[]) {
      const { b, id } = one(t);
      expect(hitPart(b, ...at(0, 1, 0.3), 1)).toBe(id);
    }
    const g = one('gateAnd');
    expect(hitPart(g.b, ...at(0, 2.5, 0), 1)).toBe(g.id);
  });
  it('2 端子の抵抗の当たりは変わらない', () => {
    const { b, id } = one('resistor');
    expect(hitPart(b, ...at(0, 1, 0.5), 1)).toBe(id);
    expect(hitPart(b, ...at(0, 1, 0.65), 1)).toBeNull();
    expect(hitPart(b, ...at(0, 0, 0), 1)).toBeNull();
  });
});

describe('hitPart: 端子とリード線は当たらない', () => {
  const cases: [PartType, [number, number][]][] = [
    ['opamp', [[0, -1], [0, 1], [3, 0], [0.25, -1], [0.25, 1], [1, -1.6]]],
    ['gateAnd', [[0, -1], [0, 1], [3, 0], [0.3, -1], [0.3, 1]]],
    ['gateNot', [[0, 0], [3, 0], [0.3, 0], [2.9, 0]]],
    ['multiplier', [[0, -1], [0, 1], [3, 0], [0.3, -1], [2.8, 0]]],
    ['npn', [[0, 0], [2, -1], [2, 1], [0.4, 0], [1.6, -0.9]]],
    ['nmos', [[0, 0], [2, -1], [2, 1], [0.4, 0]]],
    ['spdt', [[0, 0], [2, -1], [2, 1], [1.8, -1]]],
    ['pot', [[0, 0], [2, 0], [1, -1]]],
    ['transformer', [[0, -1], [0, 1], [3, -1], [3, 1], [0.5, -1], [2.5, 1]]],
  ];
  for (const [type, points] of cases) {
    it(`${type}: 端子・リード線の上は部品に当たらない`, () => {
      const { b } = one(type);
      for (const [lx, ly] of points) expect(hitPart(b, ...at(0, lx, ly), 1), `${type} (${lx}, ${ly})`).toBeNull();
    });
  }
  it('枠の四隅(三角形の外)も当たらない', () => {
    const { b } = one('opamp');
    expect(hitPart(b, ...at(0, 2.6, -1.2), 1)).toBeNull();
    expect(hitPart(b, ...at(0, 2.6, 1.2), 1)).toBeNull();
  });
  it('回した部品でも端子は当たらない', () => {
    const { b, id } = one('opamp', 90);
    expect(hitPart(b, ...at(90, 0, -1), 1)).toBeNull();
    expect(hitPart(b, ...at(90, 3, 0), 1)).toBeNull();
    expect(hitPart(b, ...at(90, 1, 0), 1)).toBe(id);
  });
  it('縮小したときは画面上 44 px 以上に広がる', () => {
    const { b, id } = one('delay');
    expect(hitPart(b, ...at(0, 1.5, 1.0), 1)).toBeNull(); // 箱の外(y = 40 > 36)
    expect(hitPart(b, ...at(0, 1.5, 1.0), 0.5)).toBe(id);
  });
});

describe('pickTarget: 端子の優先', () => {
  it('オペアンプの端子 3 つの上は、選択中でも配線を始める点になる', () => {
    const { b, id } = one('opamp');
    for (const p of terminalPositions(b.parts[0])) {
      const t = pickTarget(b, [], p.x * CELL, p.y * CELL, 1, { selectedId: id, armed: false });
      expect(t.kind).toBe('point');
      const u = pickTarget(b, [], p.x * CELL, p.y * CELL, 1, { selectedId: null, armed: false });
      expect(u.kind).toBe('point');
    }
  });
  it('端子から離れた本体は部品', () => {
    const { b, id } = one('opamp');
    expect(pickTarget(b, [], ...at(0, 2.5, 0), 1, { selectedId: id, armed: false })).toEqual({ kind: 'part', id });
  });
});
