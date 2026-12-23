// ワールド 8 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState, PlacedPart, Wire } from '../../board/model';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { figureBoard } from '../figure';
import { simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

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

/** 想定解から部品・配線を外し、別の部品・配線を足した盤の計算と判定 */
function evaluated(stageId: number, gone: string[], wires: Wire[], parts: PlacedPart[] = []): ReturnType<typeof evaluateBoard> {
  const s = getStage(stageId);
  const ref = figureBoard(s, { kind: 'circuit', stage: stageId, show: 'reference' });
  const board: BoardState = {
    ...ref,
    parts: [...ref.parts.filter((p) => !gone.includes(p.id)), ...parts],
    wires: [...ref.wires.filter((w) => !gone.includes(w.id)), ...wires],
  };
  return evaluateBoard(s, board);
}

/** 同じく、組みかえた盤の OUT(読む時刻は atS) */
function rebuilt(stageId: number, gone: string[], parts: PlacedPart[], wires: Wire[], atS: readonly number[] = ROWS): number[] {
  const s = getStage(stageId);
  const ev = evaluated(stageId, gone, wires, parts);
  if (!ev.sim) throw new Error(ev.issues.join());
  const { times } = ev.sim;
  const { values } = simSeries(s, ev, ev.sim, 'OUT');
  return atS.map((t) => {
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

/** 8 行の真理値表(A・B・3 つめの入力)を読む時刻。 */
const ROWS8 = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 0.125 + i * 0.25);

type Point = { label: string; x: number; y: number };

/** 測定点・印・途中の点の値を 0 と 1 で(5 V と 0 V からずれていたら落とす)。 */
function bits(stageId: number, atS: readonly number[], points: Point[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of explainTry(stageId, { points, atS: [...atS] }).series) {
    out[s.label] = s.at!
      .map(({ t, value }) => {
        const bit = value > 2.5 ? 1 : 0;
        expect(Math.abs(value - bit * 5), `${s.label} ${t} 秒 ${value}`).toBeLessThan(0.03);
        return bit;
      })
      .join('');
  }
  return out;
}

describe('id 149・68・131・70・71(ステージ 82〜86)', () => {
  it('id 149: B の逆と A がそろう行だけ 1。NOT をただの配線にすると「両方 1」の行になる', () => {
    expect(bits(149, ROWS, [{ label: 'B の逆', x: 8, y: 7 }])).toEqual({ A: '1100', B: '1010', 'B の逆': '0101', OUT: '0100' });
    expectRows(rebuilt(149, ['p1'], [], [wire('x1', 5, 7, 8, 7)]), [5, 0, 0, 0]);
  });
  it('id 68: OR は両方 0 の行、NAND は両方 1 の行を 0 にする', () => {
    const points = [{ label: 'OR', x: 10, y: 3 }, { label: 'NAND', x: 10, y: 8 }];
    expect(bits(68, ROWS, points)).toEqual({ A: '1100', B: '1010', OR: '1110', NAND: '0111', OUT: '0110' });
  });
  it('id 131: 開いた門はそのまま通し、閉じた門は 0', () => {
    const points = [{ label: 'A の門', x: 15, y: 3 }, { label: 'B の門', x: 15, y: 8 }];
    // S1・A1・B0、S1・A0・B1、S0・A1・B0、S0・A0・B1
    expect(bits(131, [0.625, 1.125, 0.875, 1.375], points)).toEqual({ A: '1010', S: '1100', B: '0101', 'A の門': '1000', 'B の門': '0001', OUT: '1001' });
  });
  it('id 131: NOT がないと、S が 1 の間は A と B が混ざり、0 の間は OUT が 0 のまま', () => {
    // A = 11110000、B = 11001100、S = 10101010
    expectRows(rebuilt(131, ['p1'], [], [wire('x1', 7, 7, 10, 7)], ROWS8), [5, 0, 5, 0, 5, 0, 0, 0]);
  });
  it('id 131: 門も合わせる役も NAND に替えると、閉じた門は 1、開いた門は逆。OUT は同じ', () => {
    const nand = (id: string, x: number, y: number): PlacedPart => ({ id, type: 'gateNand', x, y, rot: 0 });
    expectRows(rebuilt(131, ['p2', 'p3', 'p4'], [nand('p2', 12, 3), nand('p3', 12, 8), nand('p4', 18, 5)], [], ROWS8), [5, 5, 5, 0, 0, 5, 0, 0]);
  });
  it('id 70: C・S を並べると 10・01・01・00', () => {
    expect(bits(70, ROWS)).toEqual({ A: '1100', B: '1010', C: '1000', S: '0110' });
  });
  it('id 71: けた上がりは 1 回目か 2 回目のどちらかで、重ならない', () => {
    const points = [{ label: '和', x: 11, y: 2 }, { label: '1 回目', x: 11, y: 10 }, { label: '2 回目', x: 15, y: 6 }];
    expect(bits(71, ROWS8, points)).toEqual({
      A: '11110000', B: '11001100', C: '10101010',
      和: '00111100', '1 回目': '11000000', '2 回目': '00101000', S: '10010110', Cout: '11101000',
    });
  });
});

describe('id 69(ステージ 87)', () => {
  it('id 69: 押す・戻すの 4 つの時刻', () => {
    expect(bits(69, [0.45, 0.95, 1.45, 1.95])).toEqual({ 'S̄': '0111', 'R̄': '1101', Q: '1100', 'Q̄': '0011' });
  });
});

describe('id 132・133(ステージ 88・89)', () => {
  it('id 132: G が 1 なら片方だけ 0、G が 0 なら 1・1。1 秒の D(1)と 3 秒の D(0)を覚える', () => {
    const points = [{ label: 'D の逆', x: 6, y: 8 }, { label: 'S̄', x: 11, y: 3 }, { label: 'R̄', x: 11, y: 9 }];
    expect(bits(132, [0.9, 0.6, 1.4, 3.4], points)).toEqual({ D: '1001', G: '1100', 'D の逆': '0110', 'S̄': '0111', 'R̄': '1011', Q: '1010' });
    expect(bits(132, [0.95, 1.05, 1.5, 2.95, 3.05, 3.4])).toMatchObject({ D: '110001', Q: '111000' });
  });
  it('id 132: NOT を外し、上の門の出力 S̄ を下の門へ入れても合格', () => {
    expect(evaluated(132, ['p1', 'w3', 'w4'], [wire('x1', 8, 8, 8, 6), wire('x2', 8, 6, 11, 6), wire('x3', 11, 6, 11, 3)]).judge?.passed).toBe(true);
  });
  it('id 133: CK が 0 になるときだけ Q が変わり、4 つの状態でひと回り', () => {
    const points = [{ label: '左の D', x: 7, y: 3 }, { label: '左の Q', x: 10, y: 3 }, { label: '右の G', x: 13, y: 5 }];
    expect(bits(133, [1.125, 1.375, 1.625, 1.875], points)).toEqual({ CK: '1010', '右の G': '0101', '左の D': '1001', '左の Q': '1100', Q: '0110' });
  });
  it('id 133: 2 つを同時に開けても、ラッチを 1 つにしても、値が回り続けて決まらない', () => {
    const both = evaluated(133, ['p3'], [wire('x1', 7, 8, 10, 8)]);
    // 左のラッチを外し、CK を右の G へ、右の Q̄ を右の D へ
    const single = evaluated(133, ['p1', 'p3', 'w3', 'w4', 'w8', 'w11', 'w12', 'w13'], [wire('x1', 7, 8, 10, 8), wire('x2', 17, 1, 13, 1), wire('x3', 13, 1, 13, 3)]);
    for (const ev of [both, single]) {
      expect(ev.judge?.passed).toBe(false);
      expect(ev.sim?.warnings.length).toBeGreaterThan(0);
    }
  });
});

describe('id 139(ステージ 90)', () => {
  /** 数 0〜7 のときの OUT */
  function steps(change: ExplainChange = {}): number[] {
    const atS = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => (n + 0.5) / 8);
    return explainTry(139, { ...change, atS }).series.find((s) => s.label === 'OUT')!.at!.map((a) => a.value);
  }
  it('1 段 0.625 V の 8 段(1 の位 0.625・2 の位 1.25・4 の位 2.5 V)', () => {
    steps().forEach((v, n) => expect(v).toBeCloseTo(0.625 * n, 2));
  });
  it('端なしは 0→1 が約 0.95 V、3→4 が約 0.24 V', () => {
    const v = steps({ remove: ['p1'] });
    expect(v[1]! - v[0]!).toBeCloseTo(0.95, 2);
    expect(v[4]! - v[3]!).toBeCloseTo(0.24, 2);
  });
  it('全部 10 kΩ では 4 の位(約 3.1 V)が 1 の位(約 0.38 V)の 8 倍', () => {
    const v = steps({ set: { p1: 10000, p2: 10000, p4: 10000, p6: 10000 } });
    expect(v[1]!).toBeCloseTo(0.385, 2);
    expect(v[4]!).toBeCloseTo(3.08, 2);
    expect(v[4]! / v[1]!).toBeCloseTo(8, 1);
  });
});
