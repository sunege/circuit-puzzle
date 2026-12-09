// 練習の面 31〜33(T75): 想定解の合格・仕様値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { addPart } from '../board/model';
import type { BoardState } from '../board/model';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { validateStage } from './validate';
import { withStageFixtures } from './types';
import type { StageDef } from './types';
import s31 from './data/stage31.json';
import s32 from './data/stage32.json';
import s33 from './data/stage33.json';

const empty: BoardState = { parts: [], wires: [] };
const solution = (stage: StageDef): BoardState => stage.reference;

function series(stage: StageDef, board: BoardState): Float64Array {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  if (!ev.sim) throw new Error('シミュレーションがありません');
  return readProbe(ev.sim, ev.probes[0]);
}
const last = (a: Float64Array): number => a[a.length - 1];
const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);

describe('練習の面 31〜33 の共通', () => {
  for (const [id, raw] of [[31, s31], [32, s32], [33, s33]] as const) {
    it(`面 ${id}: validateStage を通り、practice・13×13・想定解が合格し、goal・hints に「面 N」がない`, () => {
      const stage = validateStage(raw);
      expect(stage.practice).toBe(true);
      expect(stage.board).toEqual({ cols: 13, rows: 13 });
      expect(stage.slots).toBeUndefined(); // 置き場所の印はない(T259)
      expect(stage.kit).toBeDefined();
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect([stage.goal, ...stage.hints].join('')).not.toMatch(/面 ?[0-9]/);
    });
  }
});

describe('面 31「電圧を半分に」', () => {
  const stage = getStage(31);
  const free = withoutKit(stage); // 部品セットにない 1 kΩ・20 kΩ を置くため、部品セットを外す
  // 電池から上の抵抗の上までの配線(元の固定の配線 fw1・fw2。T266 で想定解へ移した)
  const top: BoardState = {
    parts: [{ id: 'p1', type: 'resistor', x: 10, y: 4, rot: 90, value: 10000 }],
    wires: stage.reference.wires.filter((w) => w.id !== 'w1'),
  };
  const resistorAt = (value: number): BoardState =>
    addPart({ parts: top.parts, wires: stage.reference.wires }, { type: 'resistor', x: 10, y: 6, rot: 90, value });

  it('想定解の OUT は 4.50 V', () => {
    expect(rel(last(series(stage, solution(stage))), 4.5)).toBeLessThan(0.01);
  });
  it('上の抵抗だけで下がない盤は 9 V で不合格', () => {
    const ev = evaluateBoard(stage, top);
    expect(rel(last(series(stage, top)), 9)).toBeLessThan(0.01);
    expect(ev.judge?.passed).toBe(false);
  });
  it('1 kΩ(0.82 V)と 20 kΩ(6.0 V)は不合格', () => {
    for (const [value, v] of [[1000, 0.82], [20000, 6.0]] as const) {
      const b = resistorAt(value);
      expect(Math.abs(last(series(free, b)) - v)).toBeLessThan(0.02);
      expect(evaluateBoard(free, b).judge?.passed).toBe(false);
    }
  });
});

describe('面 32「電流を流す」', () => {
  const stage = getStage(32);
  it('想定解の電流は 9.00 mA', () => {
    expect(rel(Math.abs(last(series(stage, solution(stage)))), 0.009)).toBeLessThan(0.01);
  });
  it('2 kΩ(4.5 mA)は不合格', () => {
    const b = addPart({ parts: [], wires: stage.reference.wires }, { type: 'resistor', x: 10, y: 6, rot: 90, value: 2000 });
    const free = withoutKit(stage); // 部品セットにない 2 kΩ を置くため、部品セットを外す
    expect(rel(Math.abs(last(series(free, b))), 0.0045)).toBeLessThan(0.01);
    expect(evaluateBoard(free, b).judge?.passed).toBe(false);
  });
});

describe('面 33「負の半分も使う」', () => {
  const stage = getStage(33);
  const crossings = (a: Float64Array, level: number): number => {
    let n = 0;
    for (let i = 1; i < a.length; i++) if (a[i - 1] < level && a[i] >= level) n++;
    return n;
  };
  it('想定解の OUT は最大 5.0 V、2 V を下から上へ 20 回横切る', () => {
    const v = series(stage, solution(stage));
    expect(rel(Math.max(...v), 5.0)).toBeLessThan(0.02);
    expect(crossings(v, 2)).toBe(20);
  });
  const half: BoardState = { parts: stage.reference.parts.filter((p) => p.id === 'p3' || p.id === 'p4'), wires: stage.reference.wires }; // 想定解の配線(元の固定の配線 fw1・fw2。T266 で移した)
  it('ダイオード 2 個だけ(半波)は不合格', () => {
    const ev = evaluateBoard(stage, half);
    expect(ev.judge?.passed).toBe(false);
    expect(crossings(series(stage, half), 2)).toBe(10);
  });
  it('固定部品にダイオードはなく、想定解の 4 個は部品セットの 4 個', () => {
    expect(withStageFixtures(stage, empty).parts.filter((p) => p.type === 'diode')).toHaveLength(0);
    expect(stage.reference.parts.filter((p) => p.type === 'diode')).toHaveLength(4);
    expect(stage.kit?.diode?.count).toBe(4);
  });
});
