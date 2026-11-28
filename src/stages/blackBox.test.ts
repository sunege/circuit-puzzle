// ブラックボックスの面(T106): 箱の部品を足して解く・箱の中には置けない・answer の判定・星・検証。
import { describe, expect, it } from 'vitest';
import { BOX_INSIDE, boxBlocks, partBoxProblem, wireBoxProblem } from '../board/blackBox';
import type { BoardState } from '../board/model';
import { judge } from '../judge/judge';
import { answerStars, blackBoxParts, isCorrectChoice, measuresOnly, withoutBlackBox } from './blackBox';
import { evaluateBoard } from './evaluate';
import { getTarget } from './target';
import { withPlayerFixtures, withStageFixtures } from './types';
import type { StageDef } from './types';
import { validateStage } from './validate';

const w = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

/** 試しの実験: 9 V → 10 kΩ → 端子 1、端子 2 → GND、OUT = 端子 1。 */
const experiment = {
  parts: [{ id: 'p1', type: 'resistor', x: 4, y: 5, rot: 0, value: 10000 }],
  wires: [w('w1', [2, 8], [2, 5]), w('w2', [2, 5], [4, 5]), w('w3', [6, 5], [8, 5]), w('w4', [6, 3], [6, 5]), w('w5', [8, 7], [6, 7]), w('w6', [6, 7], [6, 12])],
};

/** 箱は (8,4)〜(10,8)。端子 1 (8,5)・端子 2 (8,7)。中は抵抗 1 本(値は inner)。 */
function rawStage(inner = 4700, box: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 991,
    title: '試しの箱',
    goal: '箱の中身を当てる',
    durationS: 0.1,
    board: { cols: 13, rows: 13 },
    judge: { type: 'answer' },
    markers: [{ label: 'OUT', x: 6, y: 3 }],
    ground: { y: 12 },
    fixedParts: [{ id: 'b1', type: 'battery', x: 2, y: 8, rot: 90, value: 9, fixed: true }],
    fixedWires: [{ ...w('fw1', [2, 10], [2, 12]), fixed: true }],
    probes: [{ kind: 'voltage', marker: 'OUT', label: 'OUT' }],
    blackBox: {
      x: 8,
      y: 4,
      w: 3,
      h: 5,
      terminals: [{ x: 8, y: 5 }, { x: 8, y: 7 }],
      parts: [{ id: 'r1', type: 'resistor', x: 9, y: 5, rot: 90, value: inner }],
      wires: [w('w1', [8, 5], [9, 5]), w('w2', [9, 7], [8, 7])],
      choices: [{ label: '1 kΩ' }, { label: '4.7 kΩ', correct: true }, { label: '10 kΩ' }],
      measureBudget: 3,
      ...box,
    },
    hints: ['電池と抵抗をつないで測ります。'],
    circuitName: '箱の中の抵抗',
    reference: experiment,
  };
}

const stage = validateStage(rawStage());
const played = (s: StageDef): BoardState => withPlayerFixtures(s, experiment as BoardState);
const outAt = (s: StageDef, board: BoardState): number => {
  const ev = evaluateBoard(s, board);
  expect(ev.issues).toEqual([]);
  const v = ev.sim?.voltages[ev.pointNodes?.['6,3'] ?? -1];
  if (!v) throw new Error('OUT が読めません');
  return v[v.length - 1];
};

describe('箱の部品を足して解く', () => {
  it('中が 4.7 kΩ なら OUT 2.878 V', () => {
    expect(Math.abs(outAt(stage, played(stage)) - 2.878)).toBeLessThan(0.01);
  });
  it('中を 1 kΩ に変えた面では 0.818 V', () => {
    const s = validateStage(rawStage(1000));
    expect(Math.abs(outAt(s, played(s)) - 0.818)).toBeLessThan(0.01);
  });
  it('プレイヤーの盤面には箱の中身を入れず、評価・目標の側だけが足す', () => {
    expect(played(stage).parts.map((p) => p.id)).toEqual(['b1', 'p1']);
    const full = withStageFixtures(stage, played(stage));
    expect(full.parts.map((p) => p.id)).toContain('box-r1');
    expect(full.wires.map((x) => x.id)).toEqual(expect.arrayContaining(['box-w1', 'box-w2']));
    expect(blackBoxParts(stage.blackBox!)[0]).toMatchObject({ id: 'box-r1', fixed: true });
    expect(withoutBlackBox(full).parts.map((p) => p.id)).toEqual(['b1', 'p1']);
    expect(getTarget(stage).samples[0][199]).toBeCloseTo(2.878, 2);
  });
});

describe('箱の中には置けない', () => {
  it('箱の中の配線は validateBoard のエラー', () => {
    const board = played(stage);
    const bad = { ...board, wires: [...board.wires, w('w9', [9, 4], [10, 4])] };
    expect(evaluateBoard(stage, bad).issues).toContain(BOX_INSIDE);
  });
  it('端子 1 から端子 2 へ縁を通す配線もだめ(端子の点だけがよい)', () => {
    const board = played(stage);
    expect(evaluateBoard(stage, { ...board, wires: [...board.wires, w('w9', [8, 5], [8, 7])] }).issues).toContain(BOX_INSIDE);
  });
  it('部品の本体・端子', () => {
    const box = stage.blackBox!;
    expect(partBoxProblem(box, { type: 'resistor', x: 6, y: 6, rot: 0 })).toBe(BOX_INSIDE); // 端子 (8,6) は端子の点ではない
    expect(partBoxProblem(box, { type: 'resistor', x: 6, y: 5, rot: 0 })).toBeNull(); // 端子 (8,5) は箱の端子
    expect(partBoxProblem(box, { type: 'resistor', x: 7, y: 5, rot: 0 })).toBe(BOX_INSIDE); // 本体が端子の点
    expect(wireBoxProblem(box, { x: 6, y: 7 }, { x: 8, y: 7 })).toBeNull();
    expect(boxBlocks(box, { x: 10, y: 8 })).toBe(true);
    expect(boxBlocks(box, { x: 8, y: 5 })).toBe(false);
  });
});

describe('answer の判定と星', () => {
  it('judge は answer では passed: false・error: 0', () => {
    const ev = evaluateBoard(stage, played(stage));
    expect(ev.judge).toMatchObject({ passed: false, error: 0, short: false, stars: { clear: false, precision: false, cost: false } });
    const sim = ev.sim!;
    expect(judge({ spec: { type: 'answer' }, target: getTarget(stage), result: sim, probes: ev.probes, playerCost: 0 }).passed).toBe(false);
    expect(measuresOnly(stage)).toBe(true);
  });
  it('正解の選択肢', () => {
    expect(isCorrectChoice(stage.blackBox!, 1)).toBe(true);
    expect(isCorrectChoice(stage.blackBox!, 0)).toBe(false);
    expect(isCorrectChoice(stage.blackBox!, 9)).toBe(false);
  });
  it('星: 1 回目で正解なら精度、測った回数が予算以下ならコスト', () => {
    expect(answerStars(1, 3, 3)).toEqual({ clear: true, precision: true, cost: true });
    expect(answerStars(2, 3, 3)).toEqual({ clear: true, precision: false, cost: true });
    expect(answerStars(1, 4, 3)).toEqual({ clear: true, precision: true, cost: false });
    expect(answerStars(3, 0, 3)).toEqual({ clear: true, precision: false, cost: true });
  });
});

describe('validateStage', () => {
  const choices = (n: number) => [{ label: 'a', ...(n > 0 ? { correct: true } : {}) }, { label: 'b', ...(n > 1 ? { correct: true } : {}) }];
  it('正解が 0 個・2 個', () => {
    expect(() => validateStage(rawStage(4700, { choices: choices(0) }))).toThrow(/ちょうど 1 つ/);
    expect(() => validateStage(rawStage(4700, { choices: choices(2) }))).toThrow(/ちょうど 1 つ/);
  });
  it('選択肢が 1 個', () => {
    expect(() => validateStage(rawStage(4700, { choices: [{ label: 'a', correct: true }] }))).toThrow(/2〜6 個/);
  });
  it('部品が箱の外', () => {
    expect(() => validateStage(rawStage(4700, { parts: [{ id: 'r1', type: 'resistor', x: 7, y: 5, rot: 0, value: 1000 }] }))).toThrow(/箱の外/);
  });
  it('端子が縁でない・judge と箱の組み合わせ', () => {
    expect(() => validateStage(rawStage(4700, { terminals: [{ x: 9, y: 6 }, { x: 8, y: 7 }] }))).toThrow(/縁/);
    expect(() => validateStage({ ...rawStage(), judge: { type: 'waveform', tolerance: 0.05 } })).toThrow(/answer/);
    const { blackBox: _b, ...noBox } = rawStage();
    void _b;
    expect(() => validateStage(noBox)).toThrow(/blackBox/);
  });
  it('想定解が箱の中に置くと不正', () => {
    const raw = rawStage();
    const bad = { ...experiment, wires: [...experiment.wires, w('w9', [9, 4], [10, 4])] };
    expect(() => validateStage({ ...raw, reference: bad })).toThrow(BOX_INSIDE);
  });
});
