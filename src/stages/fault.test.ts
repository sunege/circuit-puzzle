// 故障の面(T104): ネットリストの置き換え・コスト・判定・検証・保存の往復。
import { describe, expect, it } from 'vitest';
import { boardToNetlist, FAULT_OPEN_OHMS, FAULT_SHORT_OHMS } from '../board/netlist';
import type { BoardState } from '../board/model';
import { parseBoard } from '../game/save';
import { boardCost } from './cost';
import { evaluateBoard } from './evaluate';
import { isRepairable, repairPart, repairsLeft, repairsUsedOf, resetRepairs, unrepairPart } from './fault';
import { movableFixedPartIds, movableMarkerLabels } from './fixtures';
import { getTarget } from './target';
import { netlistContextOf, withStageFixtures } from './types';
import type { StageDef } from './types';
import { validateStage } from './validate';

const resistor = (id: string, x: number, y: number, value: number) => ({ id, type: 'resistor', x, y, rot: 90, value, fixed: true });
const wire = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] }, fixed: true });

/** 9 V → 4.7 kΩ(r1)→ 4.7 kΩ(r2・故障)→ OUT → 10 kΩ(r3)→ GND。r1 と r2 の間は (10,4)。 */
function rawStage(fault: unknown = { partId: 'r2', mode: 'open', maxRepairs: 2 }, repaired: unknown = ['r2']): Record<string, unknown> {
  return {
    id: 990,
    title: '試しの故障',
    goal: '壊れた部品を見つけて直す',
    durationS: 0.1,
    board: { cols: 13, rows: 13 },
    judge: { type: 'waveform', tolerance: 0.05 },
    markers: [{ label: 'OUT', x: 10, y: 6 }],
    ground: { y: 12 },
    fixedParts: [
      { id: 'b1', type: 'battery', x: 6, y: 8, rot: 90, value: 9, fixed: true },
      resistor('r1', 10, 2, 4700),
      resistor('r2', 10, 4, 4700),
      resistor('r3', 10, 6, 10000),
    ],
    fixedWires: [wire('fw1', [6, 8], [6, 2]), wire('fw2', [6, 2], [10, 2]), wire('fw3', [6, 10], [6, 12]), wire('fw4', [10, 8], [10, 12])],
    probes: [{ kind: 'voltage', marker: 'OUT', label: 'OUT' }],
    limits: {},
    fault,
    hints: ['テスターで調べます。'],
    circuitName: '分圧回路',
    reference: { parts: [], wires: [], repaired },
  };
}

const stage = validateStage(rawStage());
const start = (s: StageDef = stage): BoardState => withStageFixtures(s, { parts: [], wires: [] });
const voltAt = (s: StageDef, board: BoardState, point: string): number => {
  const ev = evaluateBoard(s, board);
  const node = ev.pointNodes?.[point];
  if (node === undefined || !ev.sim) throw new Error('点が読めません');
  const v = ev.sim.voltages[node];
  return v[v.length - 1];
};

describe('故障の面の判定(試しの面)', () => {
  it('交換前は OUT 0 V、1 つ目と 2 つ目の間 9 V で不合格', () => {
    const board = start();
    expect(voltAt(stage, board, '10,6')).toBeCloseTo(0, 3);
    expect(voltAt(stage, board, '10,4')).toBeCloseTo(9, 3);
    expect(evaluateBoard(stage, board).judge?.passed).toBe(false);
  });

  it('2 つ目を交換すると OUT 4.639 V で合格、コストの星あり', () => {
    const board = repairPart(stage, start(), 'r2');
    expect(board.repaired).toEqual(['r2']);
    expect(Math.abs(voltAt(stage, board, '10,6') - 4.639)).toBeLessThan(0.01);
    const ev = evaluateBoard(stage, board);
    expect(ev.judge?.passed).toBe(true);
    expect(ev.judge?.stars.cost).toBe(true);
    expect(ev.playerCost).toBe(getTarget(stage).referenceCost);
  });

  it('1 つ目と 2 つ目を交換すると合格だがコストの星なし', () => {
    const board = repairPart(stage, repairPart(stage, start(), 'r1'), 'r2');
    const ev = evaluateBoard(stage, board);
    expect(ev.judge?.passed).toBe(true);
    expect(ev.judge?.stars.cost).toBe(false);
    expect(ev.playerCost).toBe(2 * getTarget(stage).referenceCost);
  });

  it('1 つ目だけ交換すると不合格', () => {
    expect(evaluateBoard(stage, repairPart(stage, start(), 'r1')).judge?.passed).toBe(false);
  });

  it('目標は直した回路の出力。想定解のコストは交換した部品の値段', () => {
    const t = getTarget(stage);
    expect(t.samples[0][t.samples[0].length - 1]).toBeCloseTo(4.639, 2);
    expect(t.referenceCost).toBe(5);
    expect(boardCost(start())).toBe(0);
  });
});

describe('ネットリストの置き換え', () => {
  const r2Of = (s: StageDef, board: BoardState) => boardToNetlist(board, netlistContextOf(s, board)).netlist.elements.find((e) => e.id === 'r2');

  it('open は 1 GΩ、short は 1 mΩ の抵抗(id はそのまま)。交換すると元の部品', () => {
    expect(r2Of(stage, start())).toMatchObject({ kind: 'resistor', ohms: FAULT_OPEN_OHMS });
    const short = validateStage(rawStage({ partId: 'r2', mode: 'short', maxRepairs: 2 }));
    expect(r2Of(short, start(short))).toMatchObject({ kind: 'resistor', ohms: FAULT_SHORT_OHMS });
    expect(r2Of(short, repairPart(short, start(short), 'r2'))).toMatchObject({ kind: 'resistor', ohms: 4700 });
  });

  it('short では OUT = 9 × 10 / 14.7 = 6.12 V', () => {
    const short = validateStage(rawStage({ partId: 'r2', mode: 'short', maxRepairs: 2 }));
    expect(voltAt(short, start(short), '10,6')).toBeCloseTo((9 * 10) / 14.7, 2);
  });

  it('value は同じ種類の別の値。OUT = 9 × 10 / 61.7 = 1.46 V', () => {
    const v = validateStage(rawStage({ partId: 'r2', mode: 'value', value: 47000, maxRepairs: 2 }));
    expect(r2Of(v, start(v))).toMatchObject({ kind: 'resistor', ohms: 47000 });
    expect(voltAt(v, start(v), '10,6')).toBeCloseTo((9 * 10) / 61.7, 2);
  });

  it('ダイオードの open も 2 つの端子の間の抵抗になる', () => {
    const raw = rawStage({ partId: 'd1', mode: 'open', maxRepairs: 2 }, ['d1']);
    (raw.fixedParts as unknown[]).push({ id: 'd1', type: 'diode', x: 2, y: 4, rot: 0, fixed: true });
    const s = validateStage(raw);
    const d = boardToNetlist(start(s), netlistContextOf(s, start(s))).netlist.elements.find((e) => e.id === 'd1');
    expect(d).toMatchObject({ kind: 'resistor', ohms: FAULT_OPEN_OHMS });
  });
});

describe('交換と編集できない盤', () => {
  it('交換できるのは固定の 2 端子の部品(電池を除く)。交換済みは同じ盤面', () => {
    const board = start();
    expect(isRepairable(board.parts.find((p) => p.id === 'r2')!)).toBe(true);
    expect(isRepairable(board.parts.find((p) => p.id === 'b1')!)).toBe(false);
    expect(repairPart(stage, board, 'b1')).toBe(board);
    const once = repairPart(stage, board, 'r2');
    expect(repairPart(stage, once, 'r2')).toBe(once);
  });

  it('故障の面では電源も OUT も動かせない', () => {
    expect(movableFixedPartIds(stage).size).toBe(0);
    expect(movableMarkerLabels(stage).size).toBe(0);
  });
});

describe('validateStage の検証', () => {
  const bad = (fault: unknown, repaired: unknown = ['r2']) => () => validateStage(rawStage(typeof fault === 'object' && fault && !('maxRepairs' in fault) ? { ...fault, maxRepairs: 2 } : fault, repaired));
  it('部品がない・2 端子でない・電池・value の抜け・候補にない値を拒否する', () => {
    expect(bad({ partId: 'zz', mode: 'open' })).toThrow(/fault.partId/);
    expect(bad({ partId: 'b1', mode: 'open' })).toThrow(/電池・信号源/);
    expect(bad({ partId: 'r2', mode: 'value' })).toThrow(/fault.value/);
    expect(bad({ partId: 'r2', mode: 'value', value: 1234 })).toThrow(/候補の値/);
    expect(bad({ partId: 'r2', mode: 'broken' })).toThrow(/fault.mode/);
    expect(bad({ partId: 'r2', mode: 'open', value: 1000 })).toThrow(/fault.value/);
  });

  it('3 端子の部品を拒否する', () => {
    const raw = rawStage({ partId: 'q1', mode: 'open', maxRepairs: 2 }, ['q1']);
    (raw.fixedParts as unknown[]).push({ id: 'q1', type: 'npn', x: 2, y: 4, rot: 0, fixed: true });
    expect(() => validateStage(raw)).toThrow(/2 端子/);
  });

  it('故障のない面の reference.repaired・交換できない部品の repaired を拒否する', () => {
    const raw = rawStage();
    delete raw.fault;
    expect(() => validateStage(raw)).toThrow(/reference.repaired/);
    expect(bad({ partId: 'r2', mode: 'open' }, ['b1'])).toThrow(/reference.repaired/);
  });
});

describe('repaired の保存', () => {
  it('lastBoard の読み込みで repaired を残す(往復)。空や不正な形は省く', () => {
    const board = repairPart(stage, start(), 'r2');
    const back = parseBoard(JSON.parse(JSON.stringify(board)));
    expect(back?.repaired).toEqual(['r2']);
    expect(parseBoard({ parts: [], wires: [], repaired: [] })?.repaired).toBeUndefined();
    expect(parseBoard({ parts: [], wires: [], repaired: [1] })?.repaired).toBeUndefined();
  });
});

describe('交換できる回数(T245)', () => {
  it('交換のたびに数え、使い切ると交換できない。元に戻しても回数は戻らない', () => {
    const b0 = start();
    expect(repairsLeft(stage, b0)).toBe(2);
    const b1 = repairPart(stage, b0, 'r1');
    expect([repairsUsedOf(b1), repairsLeft(stage, b1)]).toEqual([1, 1]);
    const b2 = unrepairPart(b1, 'r1');
    expect(b2.repaired).toBeUndefined();
    expect([repairsUsedOf(b2), repairsLeft(stage, b2)]).toEqual([1, 1]);
    const b3 = repairPart(stage, b2, 'r2');
    expect(repairsLeft(stage, b3)).toBe(0);
    expect(b3.repaired).toEqual(['r2']);
    expect(repairPart(stage, b3, 'r1')).toBe(b3);
    expect(repairPart(stage, unrepairPart(b3, 'r2'), 'r3')).toEqual(unrepairPart(b3, 'r2'));
    expect(unrepairPart(b3, 'r3')).toBe(b3);
  });

  it('最初からで交換も回数も 0 に戻る。元に戻すとコストの星も戻る', () => {
    const used = repairPart(stage, repairPart(stage, start(), 'r1'), 'r2'); // 2 回
    const reset = resetRepairs(used);
    expect(reset.repaired).toBeUndefined();
    expect(reset.repairsUsed).toBeUndefined();
    expect(repairsLeft(stage, reset)).toBe(2);
    expect(evaluateBoard(stage, unrepairPart(used, 'r1')).judge?.stars.cost).toBe(true);
  });

  it('repairsUsed がない古い盤は repaired の数を使った回数とする', () => {
    expect(repairsUsedOf({ repaired: ['r1'] })).toBe(1);
    expect(repairsLeft(stage, { repaired: ['r1', 'r2'] })).toBe(0);
  });

  it('maxRepairs の抜け・0・小数・想定解より少ない値を拒否する', () => {
    const raw = (f: Record<string, unknown>, repaired: unknown = ['r2']) => () => validateStage(rawStage({ partId: 'r2', mode: 'open', maxRepairs: 2, ...f }, repaired));
    expect(raw({ maxRepairs: undefined })).toThrow(/fault.maxRepairs/);
    expect(raw({ maxRepairs: 0 })).toThrow(/fault.maxRepairs/);
    expect(raw({ maxRepairs: 1.5 })).toThrow(/fault.maxRepairs/);
    expect(raw({ maxRepairs: 1 }, ['r1', 'r2'])).toThrow(/想定解の交換の数/);
    expect(raw({ maxRepairs: 1 })).not.toThrow();
  });

  it('repairsUsed を保存して読み直す。ない・不正なら省く', () => {
    const board = unrepairPart(repairPart(stage, start(), 'r1'), 'r1');
    expect(parseBoard(JSON.parse(JSON.stringify(board)))?.repairsUsed).toBe(1);
    expect(parseBoard({ parts: [], wires: [], repaired: ['r1'] })?.repairsUsed).toBeUndefined();
    expect(parseBoard({ parts: [], wires: [], repairsUsed: -1 })?.repairsUsed).toBeUndefined();
    expect(parseBoard({ parts: [], wires: [], repairsUsed: 1.5 })?.repairsUsed).toBeUndefined();
  });
});
