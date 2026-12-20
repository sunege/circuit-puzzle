// ワールド 8 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState, PlacedPart, Wire } from '../../board/model';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { figureBoard } from '../figure';
import { simSeries } from '../wave';

/** 真理値表の 4 行(A・B が 1・1 → 1・0 → 0・1 → 0・0)を読む時刻。 */
const ROWS = [0.25, 0.75, 1.25, 1.75];

function rows(stageId: number, change: ExplainChange = {}, label = 'OUT'): number[] {
  const found = explainTry(stageId, { ...change, atS: ROWS }).series.find((s) => s.label === label);
  if (!found) throw new Error(`${label} の値がありません`);
  return found.at!.map((a) => a.value);
}

function expectRows(actual: readonly number[], expected: readonly number[]): void {
  expected.forEach((v, i) => expect(Math.abs(actual[i]! - v), `${i + 1} 行目 ${actual[i]}`).toBeLessThan(0.03));
}

const wire = (id: string, x1: number, y1: number, x2: number, y2: number): Wire => ({ id, from: { x: x1, y: y1 }, to: { x: x2, y: y2 } });

/** 想定解から部品・配線を外し、別の部品・配線を足した盤の OUT */
function rebuilt(stageId: number, gone: string[], parts: PlacedPart[], wires: Wire[]): number[] {
  const s = getStage(stageId);
  const ref = figureBoard(s, { kind: 'circuit', stage: stageId, show: 'reference' });
  const board: BoardState = {
    ...ref,
    parts: [...ref.parts.filter((p) => !gone.includes(p.id)), ...parts],
    wires: [...ref.wires.filter((w) => !gone.includes(w.id)), ...wires],
  };
  const ev = evaluateBoard(s, board);
  if (!ev.sim) throw new Error(ev.issues.join());
  const { times } = ev.sim;
  const { values } = simSeries(s, ev, ev.sim, 'OUT');
  return ROWS.map((t) => {
    let near = 0;
    for (let i = 0; i < times.length; i++) if (Math.abs(times[i]! - t) < Math.abs(times[near]! - t)) near = i;
    return values[near]!;
  });
}

describe('id 60・61(ステージ 66・67)', () => {
  it('id 60: 約 4.3 V と 0 V。配線だけでつなぐと、片方だけ 1 のとき 2.5 V', () => {
    expectRows(rows(60), [4.3, 4.3, 4.3, 0]);
    expectRows(rebuilt(60, ['p1', 'p2'], [], [wire('x1', 3, 8, 5, 8), wire('x2', 5, 8, 7, 8)]), [5, 2.5, 2.5, 0]);
  });
  it('id 61: 約 4.55 V と約 0.7 V。抵抗が 100 kΩ なら 2.5 V、なければ 0 V', () => {
    expectRows(rows(61), [4.55, 0.7, 0.7, 0.7]);
    expect(rows(61, { set: { p1: 100000 } })[0]).toBeCloseTo(2.5, 2);
    expectRows(rows(61, { remove: ['p1'] }), [0, 0, 0, 0]);
    // p2 が A、p3 が B のダイオード
    expect(rows(61, { remove: ['p2'] })[2]).toBeCloseTo(4.55, 1);
    expect(rows(61, { remove: ['p3'] })[1]).toBeCloseTo(4.55, 1);
  });
});

describe('id 62・63(ステージ 68・69)', () => {
  it('id 62: 約 0.2 V と約 4.95 V。コレクタが 10 kΩ なら 0.20 V と 4.55 V で、どちらも正解', () => {
    expectRows(rows(62), [0.205, 0.205, 4.95, 4.95]);
    const change = { set: { p3: 10000 } };
    expectRows(rows(62, change), [0.2, 0.2, 4.55, 4.55]);
    expect(explainTry(62, change).judge?.passed).toBe(true);
    expect(5 - rows(62)[0]!).toBeCloseTo(4.8, 1); // 1 kΩ なので mA と同じ数
  });
  it('id 63: 片方だけ 1 のときベースに残るのは約 0.36 mA。B を 1 kΩ にするとベース約 0.45 V', () => {
    const points = [{ label: 'ベース', x: 8, y: 7 }];
    expectRows(rows(63), [0.205, 0.205, 0.205, 4.95]);
    const base = rows(63, { points }, 'ベース')[1]!;
    expect((5 - base) / 10).toBeCloseTo(0.43, 2);
    expect((5 - base) / 10 - base / 10).toBeCloseTo(0.36, 2);
    expect(rows(63, { points, set: { p4: 1000 } }, 'ベース')[1]).toBeCloseTo(0.45, 2);
    expect(rows(63, { set: { p4: 1000 } })[1]).toBeCloseTo(4.95, 1);
    expect(rows(63, { set: { p1: 100000, p4: 100000 } })[1]).toBeCloseTo(1.39, 1);
  });
  it('id 63: トランジスタを 2 個並べる形でも NOR になる', () => {
    const out = rebuilt(
      63,
      ['w3', 'w4', 'w5', 'w7', 'w8', 'w9', 'p3'],
      [
        { id: 'n2', type: 'npn', x: 6, y: 5, rot: 0 },
        { id: 'p3', type: 'resistor', x: 4, y: 3, rot: 0, value: 1000 },
      ],
      [
        wire('k1', 2, 4, 2, 3), wire('k2', 2, 3, 4, 3), wire('k3', 6, 3, 8, 3), wire('k4', 8, 3, 8, 4),
        wire('k5', 8, 3, 10, 3), wire('k6', 10, 3, 10, 6), wire('k7', 10, 6, 11, 6), wire('k8', 8, 6, 9, 6),
        wire('k9', 9, 6, 9, 9), wire('k10', 9, 9, 10, 9), wire('k11', 10, 8, 10, 9), wire('k12', 10, 9, 10, 12),
      ],
    );
    expectRows(out, [0.2, 0.2, 0.2, 4.95]);
  });
});

describe('id 64・65(ステージ 70・71)', () => {
  it('id 64: 両方 1 で約 0.4 V、ほかは約 4.95 V。上のベースは約 0.9 V', () => {
    expectRows(rows(64), [0.41, 4.95, 4.95, 4.95]);
    expect(rows(64, { points: [{ label: '上のベース', x: 7, y: 5 }] }, '上のベース')[0]).toBeCloseTo(0.9, 1);
  });
  it('id 65: 開くと約 0.02 V・LED に約 19 mA、閉じると 3 V', () => {
    expectRows(rows(65), [0.02, 3, 0.02, 3]);
    const led = rows(65, { points: [{ label: 'LED の上', x: 6, y: 1 }] }, 'LED の上')[0]!;
    expect(led).toBeCloseTo(2.2, 1);
    expect(((5 - led) / 150) * 1000).toBeCloseTo(18.6, 0);
  });
});

describe('id 66・67(ステージ 72・73)', () => {
  it('id 66: 0 V と 5 V。P か N を外すと 2.5 V で止まる。1 kΩ には約 2.5 mA', () => {
    expectRows(rows(66), [0, 0, 5, 5]);
    expectRows(rows(66, { remove: ['p1'] }), [0, 0, 2.5, 2.5]);
    expectRows(rows(66, { remove: ['p2'] }), [2.5, 2.5, 5, 5]);
  });
  it('id 67: 両方 1 だけ 0 V。外した FET の受け持ちの行だけ 2.5 V', () => {
    expectRows(rows(67), [0, 5, 5, 5]);
    expectRows(rows(67, { remove: ['p1'] }), [0, 5, 2.5, 5]);
    expectRows(rows(67, { remove: ['p2'] }), [0, 2.5, 5, 5]);
    expectRows(rows(67, { remove: ['p3'] }), [2.5, 5, 5, 5]);
  });
});
