// 論理の判定(T113): 試しの面(OR を作る)で、判定・星・手がかり・方形波の約束を確かめる。
import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { diagnose } from '../stages/diagnose';
import { getTarget } from '../stages/target';
import { withPlayerFixtures } from '../stages/types';
import type { StageDef } from '../stages/types';
import { validateStage } from '../stages/validate';
import { LOGIC_HIGH_V, LOGIC_LOW_V, LOGIC_PRECISION_V, logicBit, nearestStepIndex } from './judge';

const w = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const src = (id: string, x: number, hz: number) => ({
  id,
  type: 'acSource',
  x,
  y: 10,
  rot: 90,
  fixed: true,
  params: { amplitude: 2.5, offset: 2.5, hz, wave: 'square' },
});

/** ダイオード 2 個の OR(OUT → 100 kΩ → GND)。 */
const orBoard = {
  parts: [
    { id: 'd1', type: 'diode', x: 2, y: 8, rot: 0 },
    { id: 'd2', type: 'diode', x: 6, y: 8, rot: 180 },
    { id: 'r1', type: 'resistor', x: 4, y: 8, rot: 90, value: 100000 },
  ],
  wires: [w('w1', [2, 10], [2, 8]), w('w2', [6, 10], [6, 8]), w('w3', [4, 10], [4, 12])],
};

const AT = [0.25, 0.75, 1.25, 1.75];
const IN: (0 | 1)[][] = [[1, 1], [1, 0], [0, 1], [0, 0]];

function rawStage(out: (0 | 1)[]): Record<string, unknown> {
  return {
    id: 992,
    title: '試しの論理',
    goal: 'A または B が 1 のとき OUT を 1 に',
    durationS: 2,
    board: { cols: 13, rows: 13 },
    judge: { type: 'logic', inputs: ['A', 'B'], rows: AT.map((atS, i) => ({ atS, in: IN[i], out: [out[i]] })) },
    markers: [{ label: 'OUT', x: 4, y: 8 }],
    ground: { y: 12 },
    fixedParts: [src('a1', 2, 0.5), src('b1', 6, 1)],
    probes: [{ kind: 'voltage', marker: 'OUT', label: 'OUT' }],
    limits: { diode: 2, resistor: 2 },
    hints: ['ダイオードで 2 つの入力を合わせます。'],
    circuitName: 'ダイオードの OR',
    reference: orBoard,
  };
}

const orStage = validateStage(rawStage([1, 1, 1, 0]));
const andStage = validateStage(rawStage([1, 0, 0, 0]));
const played = (s: StageDef, b: unknown): BoardState => withPlayerFixtures(s, b as BoardState);
const outs = (s: StageDef, b: unknown): number[] => {
  const ev = evaluateBoard(s, played(s, b));
  expect(ev.issues).toEqual([]);
  return ev.judge?.logic?.map((r) => r[0].v) ?? [];
};

describe('logic の判定', () => {
  it('定数と 0/1 の決め方', () => {
    expect([LOGIC_HIGH_V, LOGIC_LOW_V, LOGIC_PRECISION_V]).toEqual([3.5, 1.5, 0.5]);
    expect([logicBit(3.5), logicBit(4.3), logicBit(1.5), logicBit(0), logicBit(2.5)]).toEqual([1, 1, 0, 0, null]);
  });

  it('OR は OUT 4.3・4.3・4.3・0 V で合格し、精度の星も取れる(想定解の出力)', () => {
    const v = outs(orStage, orBoard);
    [4.3, 4.3, 4.3, 0].forEach((e, i) => expect(v[i]).toBeCloseTo(e, 1));
    const ev = evaluateBoard(orStage, played(orStage, orBoard));
    expect(ev.judge?.passed).toBe(true);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    expect(ev.judge?.logic?.map((r) => [r[0].bit, r[0].ok])).toEqual([[1, true], [1, true], [1, true], [0, true]]);
    // 想定解の出力は rows の out と合う(面のテストで確かめる約束)
    const levels = getTarget(orStage).logicLevels ?? [];
    expect(levels.map((r) => logicBit(r[0]))).toEqual([1, 1, 1, 0]);
  });

  it('out が AND の面では不合格で error 0.5、手がかりの先頭は 2 行目', () => {
    const ev = evaluateBoard(andStage, played(andStage, orBoard));
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.error).toBeCloseTo(0.5, 9);
    expect(ev.judge?.perProbe).toEqual([0.5]);
    expect(ev.judge?.stars.clear).toBe(false);
    const d = diagnose(andStage, getTarget(andStage), ev);
    expect(d.messages[0]).toMatch(/^A=1, B=0 のとき OUT が 4\.\d\d V\(0 のはず。1\.5 V 以下で 0\)$/);
  });

  it('2.5 V になる回路は決まらない(null)で不合格', () => {
    const divider = {
      parts: [
        { id: 'r1', type: 'resistor', x: 2, y: 8, rot: 0, value: 10000 },
        { id: 'r2', type: 'resistor', x: 4, y: 8, rot: 90, value: 10000 },
      ],
      wires: [w('w1', [2, 10], [2, 8]), w('w3', [4, 10], [4, 12])],
    };
    const ev = evaluateBoard(orStage, played(orStage, divider));
    expect(ev.issues).toEqual([]);
    const first = ev.judge?.logic?.[0][0];
    expect(first?.v).toBeCloseTo(2.5, 1);
    expect(first?.bit).toBeNull();
    expect(ev.judge?.passed).toBe(false);
    const d = diagnose(orStage, getTarget(orStage), ev);
    expect(d.messages[0]).toContain('1.5〜3.5 V の間で 0 か 1 か決まりません');
  });

  it('方形波の約束(t = 0 で高い)と行の時刻で、入力が期待どおり', () => {
    const ev = evaluateBoard(orStage, played(orStage, orBoard));
    const a = ev.sim?.voltages[ev.pointNodes?.['2,8'] ?? -1];
    const b = ev.sim?.voltages[ev.pointNodes?.['6,8'] ?? -1];
    if (!ev.sim || !a || !b) throw new Error('A・B が読めません');
    AT.forEach((t, i) => {
      const k = nearestStepIndex(ev.sim?.times ?? [], t);
      expect(a[k]).toBeCloseTo(IN[i][0] * 5, 1);
      expect(b[k]).toBeCloseTo(IN[i][1] * 5, 1);
    });
  });

  it('形の検証: 行の長さ・時刻・out の値', () => {
    const bad = (mut: (j: { rows: { atS: number; in: number[]; out: number[] }[]; inputs: string[] }) => void): void => {
      const raw = rawStage([1, 1, 1, 0]);
      const j = raw.judge as { rows: { atS: number; in: number[]; out: number[] }[]; inputs: string[] };
      mut(j);
      expect(() => validateStage(raw)).toThrow();
    };
    bad((j) => (j.rows = []));
    bad((j) => (j.rows[0].in = [1]));
    bad((j) => (j.rows[0].out = [1, 0]));
    bad((j) => (j.rows[0].atS = 2.5));
    bad((j) => (j.rows[0].out = [2]));
  });
});
