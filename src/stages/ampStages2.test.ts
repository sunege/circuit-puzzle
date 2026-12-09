// 増幅の面 55〜58(T112): 想定解の合格・測定値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { isFreeStage } from './types';
import type { StageDef } from './types';
import { displayNo } from './worlds';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);
const wire = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const part = (id: string, type: PlacedPart['type'], x: number, y: number, rot: PlacedPart['rot'], value?: number): PlacedPart => ({
  id, type, x, y, rot, ...(value === undefined ? {} : { value }),
});
const without = (board: BoardState, ...ids: string[]): BoardState => ({ ...board, parts: board.parts.filter((p) => !ids.includes(p.id)) });
const withValues = (board: BoardState, values: Record<string, number>): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.id in values ? { ...p, value: values[p.id] } : p)),
});
const add = (board: BoardState, parts: PlacedPart[], wires: Wire[]): BoardState => ({
  ...board,
  parts: [...board.parts, ...parts],
  wires: [...board.wires, ...wires],
});

/** 判定区間の OUT の最小・最大。 */
function outRange(stage: StageDef, board: BoardState): [number, number] {
  const ev = evaluateBoard(stage, board);
  const m = stage.markers[0];
  const node = ev.pointNodes?.[`${m.x},${m.y}`];
  if (node === undefined || !ev.sim) throw new Error('OUT が読めません');
  const dt = stage.dtS ?? 1e-3;
  const fromS = stage.judge.type === 'waveform' ? (stage.judge.fromS ?? 0) : 0;
  const v = ev.sim.voltages[node].filter((_, i) => i * dt >= fromS);
  return [Math.min(...v), Math.max(...v)];
}

const fails = (stage: StageDef, board: BoardState, label: string): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues, label).toEqual([]);
  expect(ev.judge?.passed, label).toBe(false);
};
const passes = (stage: StageDef, board: BoardState, label: string): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues, label).toEqual([]);
  expect(ev.judge?.passed, label).toBe(true);
};

describe('増幅の面 55〜58 の想定解', () => {
  for (const id of [55, 56, 57, 58]) {
    it(`面 ${id}: 想定解は issues なし・passed・星 3 つ・焼けなし`, () => {
      const stage = getStage(id);
      expect(isFreeStage(stage)).toBe(false); // 部品セットの面(T261)
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
      expect(ev.burned).toEqual([]);
    });
  }

  it('判定区間の OUT の最小・最大が試作と一致する', () => {
    const want: [number, number, number][] = [
      [55, 0, 8.789],
      [56, -2.993, 2.993],
      [57, -0.844, 0.846],
      [58, -1.065, 1.064],
    ];
    for (const [id, lo, hi] of want) {
      const [a, b] = outRange(getStage(id), solution(getStage(id)));
      expect(a, `面 ${id} 最小`).toBeCloseTo(lo, 2);
      expect(b, `面 ${id} 最大`).toBeCloseTo(hi, 2);
    }
  });

  it('PNP は面 55 で初登場し、並びでは表示 53 番目', () => {
    expect(getStage(55).debut).toEqual({ pnp: 1 });
    expect(displayNo(55)).toBe(53);
  });
});

describe('面 55「上側のスイッチ」', () => {
  const stage = getStage(55);
  const free = withoutKit(stage); // 部品セットにない値(1 kΩ・470 kΩ)を置いて確かめる素材
  const sol = solution(stage);
  it('通らない: ベースの抵抗 470 kΩ・100 kΩ、NPN のエミッタフォロワ', () => {
    fails(free, withValues(sol, { p1: 470000 }), '470 kΩ');
    fails(stage, withValues(sol, { p1: 100000 }), '100 kΩ');
    // NPN は手持ちにないので、上限を NPN に替えた面で確かめる(同じ配線のエミッタフォロワ)
    const npnStage: StageDef = withoutKit(stage, { limits: { npn: 1, resistor: 1 } });
    fails(npnStage, { ...without(sol, 'p2'), parts: [...without(sol, 'p2').parts, part('p2', 'npn', 6, 4, 0)] }, 'NPN');
  });
  it('1 kΩ は通る', () => {
    passes(free, withValues(sol, { p1: 1000 }), '1 kΩ');
  });
});

describe('面 56「ひずみを消す」', () => {
  const stage = getStage(56);
  const free = withoutKit(stage); // 部品セットにない値を置いて確かめる素材
  const sol = solution(stage);
  it('通らない: 両方のベースを IN に直結(0 V 付近が平ら)・バイアスの抵抗 47 kΩ', () => {
    const direct = add(without(sol, 'p1', 'p2', 'p3', 'p4'), [], [
      wire('x1', [4, 5], [4, 3]), wire('x2', [4, 3], [6, 3]), wire('x3', [4, 5], [4, 7]), wire('x4', [4, 7], [6, 7]),
    ]);
    fails(stage, direct, '直結');
    const [a, b] = outRange(stage, direct);
    expect(a).toBeCloseTo(-2.298, 2);
    expect(b).toBeCloseTo(2.298, 2);
    fails(free, withValues(sol, { p1: 47000, p4: 47000 }), '47 kΩ');
  });
  it('1 kΩ・2.2 kΩ は通る', () => {
    for (const r of [1000, 2200]) passes(free, withValues(sol, { p1: r, p4: r }), `${r} Ω`);
  });
});

describe('面 57「差だけを大きく」', () => {
  const stage = getStage(57);
  const free = withoutKit(stage); // 部品セットにない値を置いて確かめる素材
  const sol = solution(stage);
  it('通らない: トランジスタ 1 個・エミッタの抵抗 220 Ω・エミッタの抵抗なし', () => {
    const base = without(sol, 'p2', 'p4', 'p6', 'p8');
    const single = add(
      { ...base, wires: base.wires.filter((w) => !(w.from.x === 12 || w.from.x === 14 || (w.from.x === 6 && w.from.y === 8))) },
      [part('x1', 'capacitor', 6, 4, 0, 1e-5)],
      [wire('x2', [6, 8], [9, 8]), wire('x3', [8, 4], [14, 4]), wire('x4', [14, 4], [14, 6])],
    );
    fails(stage, single, 'エミッタ接地 1 個');
    fails(free, withValues(sol, { p5: 220, p6: 220 }), '220 Ω');
    const noRe = add(without(sol, 'p5', 'p6'), [], [wire('x1', [6, 6], [6, 8]), wire('x2', [12, 6], [12, 8])]);
    fails(stage, noRe, 'エミッタの抵抗なし');
  });
  it('まとめた先の抵抗 10 kΩ は通る', () => {
    passes(free, withValues(sol, { p7: 10000 }), '10 kΩ');
  });
});

describe('面 58「小さな声でスピーカーを鳴らす」', () => {
  const stage = getStage(58);
  const free = withoutKit(stage); // 部品セットにない値を置いて確かめる素材
  const sol = solution(stage);
  const pushPull = ['p10', 'p11', 'p12', 'p13', 'p14', 'p15'];
  const pushPullWires = (w: Wire): boolean => w.from.x === 19 || (w.from.x === 16 && w.from.y === 5);
  it('通らない: プッシュプルなし・バイアスなし・2 段目なし・バイアスの抵抗 47 kΩ', () => {
    const noPush = add(
      { ...without(sol, ...pushPull), wires: sol.wires.filter((w) => !pushPullWires(w)) },
      [],
      [wire('x1', [16, 5], [19, 5])],
    );
    fails(stage, noPush, 'プッシュプルなし');
    const noBias = add(without(sol, 'p11', 'p12'), [], [wire('x1', [17, 3], [17, 5]), wire('x2', [17, 5], [17, 7])]);
    fails(stage, noBias, 'バイアスなし');
    const stage2 = ['p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
    const oneStage = add(
      { ...without(sol, ...stage2), wires: sol.wires.filter((w) => !(w.from.x === 10 || w.from.x === 14 || w.from.x === 13)) },
      [],
      [wire('x1', [10, 5], [14, 5])],
    );
    fails(stage, oneStage, '2 段目なし');
    fails(free, withValues(sol, { p10: 47000, p13: 47000 }), '47 kΩ');
  });
  it('スピーカーは焼けない(平均電力 5.7 mW)', () => {
    expect(evaluateBoard(stage, sol).burned).toEqual([]);
  });
});
