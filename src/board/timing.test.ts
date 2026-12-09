import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { withoutKit } from '../stages/kitFixture';
import { constraintsOf, isTimingLocked } from '../stages/types';
import { validateStage } from '../stages/validate';
import { parseSave, exportSave, importSave } from '../game/save';
import { applyClear, createInitialSave } from '../game/progress';
import { placeCheck } from '../ui/placement';
import { switchMarks } from '../ui/graph';
import { addPart, defaultTiming, EMPTY_BOARD, setPartTiming, rotatePart, movePart, validateBoard } from './model';
import type { BoardConstraints, BoardState } from './model';
import { boardToNetlist, partSwitchEvents } from './netlist';

const constraints: BoardConstraints = { cols: 10, rows: 8, limits: { switch: 2, spdt: 1, resistor: 1 }, durationS: 3 };

const withSwitch = (): BoardState => addPart(EMPTY_BOARD, { type: 'switch', x: 0, y: 0, timing: { start: 0, flips: [1] } });

describe('setPartTiming', () => {
  it('switch・spdt の timing を変える。同じ値・ほかの部品・固定部品は元の盤面', () => {
    const b = withSwitch();
    const next = setPartTiming(b, 'p1', { start: 1, flips: [0.5, 2] });
    expect(next.parts[0].timing).toEqual({ start: 1, flips: [0.5, 2] });
    expect(setPartTiming(next, 'p1', { start: 1, flips: [0.5, 2] })).toBe(next);
    const r = addPart(b, { type: 'resistor', x: 4, y: 0, value: 100 });
    expect(setPartTiming(r, 'p2', { start: 0, flips: [] })).toBe(r);
    const fixed = addPart(EMPTY_BOARD, { type: 'switch', x: 0, y: 0, fixed: true });
    expect(setPartTiming(fixed, 'p1', { start: 1, flips: [] })).toBe(fixed);
  });
  it('移動・回転では timing を残す', () => {
    const b = withSwitch();
    expect(movePart(b, 'p1', 2, 2).parts[0].timing).toEqual({ start: 0, flips: [1] });
    expect(rotatePart(b, 'p1').parts[0].timing).toEqual({ start: 0, flips: [1] });
  });
  it('defaultTiming は観測時間の 1/3(0.1 秒に丸め、最小 0.1)', () => {
    expect(defaultTiming(3)).toEqual({ start: 0, flips: [1] });
    expect(defaultTiming(2)).toEqual({ start: 0, flips: [0.7] });
    expect(defaultTiming(0.1)).toEqual({ start: 0, flips: [0.1] });
  });
});

describe('validateBoard: timing', () => {
  const check = (timing: unknown, durationS?: number): string[] => {
    const b: BoardState = { parts: [{ id: 'p1', type: 'switch', x: 0, y: 0, rot: 0, timing: timing as never }], wires: [] };
    return validateBoard(b, { ...constraints, durationS });
  };
  it('正しい timing は通る', () => {
    expect(check({ start: 1, flips: [0.1, 0.2, 2.9] }, 3)).toEqual([]);
    expect(check({ start: 0, flips: [] }, 3)).toEqual([]);
  });
  it('形・順序・刻み・個数・観測時間の外を拒否する', () => {
    expect(check({ start: 2, flips: [] })).toHaveLength(1);
    expect(check({ start: 0, flips: 'x' })).toHaveLength(1);
    expect(check({ start: 0, flips: [0] })).toHaveLength(1);
    expect(check({ start: 0, flips: [1, 1] })).toHaveLength(1);
    expect(check({ start: 0, flips: [2, 1] })).toHaveLength(1);
    expect(check({ start: 0, flips: [0.03] })).toHaveLength(1);
    expect(check({ start: 0, flips: [0.05, 0.15] })).toEqual([]); // 面のスイッチの時刻(回路例。T242)
    expect(check({ start: 0, flips: [0.1, 0.2, 0.3, 0.4, 0.5] })).toHaveLength(1);
    expect(check({ start: 0, flips: [3] }, 3)).toHaveLength(1);
    expect(check({ start: 0, flips: [3] })).toEqual([]);
  });
  it('switch・spdt 以外が timing を持つと拒否する', () => {
    const b: BoardState = { parts: [{ id: 'p1', type: 'resistor', x: 0, y: 0, rot: 0, value: 100, timing: { start: 0, flips: [] } }], wires: [] };
    expect(validateBoard(b, constraints)).toHaveLength(1);
  });
});

describe('partSwitchEvents', () => {
  const none = {};
  it('switch: start 0 は開から、start 1 は t = 0 の閉から。flips ごとに反転', () => {
    expect(partSwitchEvents({ type: 'switch', timing: { start: 0, flips: [1, 2] } }, none)).toEqual([
      { t: 1, closed: true },
      { t: 2, closed: false },
    ]);
    expect(partSwitchEvents({ type: 'switch', timing: { start: 1, flips: [1] } }, none)).toEqual([
      { t: 0, closed: true },
      { t: 1, closed: false },
    ]);
  });
  it('spdt: start 0 は a から、start 1 は t = 0 の b から', () => {
    expect(partSwitchEvents({ type: 'spdt', timing: { start: 0, flips: [1, 2] } }, none)).toEqual([
      { t: 1, to: 'b' },
      { t: 2, to: 'a' },
    ]);
    expect(partSwitchEvents({ type: 'spdt', timing: { start: 1, flips: [1] } }, none)).toEqual([
      { t: 0, to: 'b' },
      { t: 1, to: 'a' },
    ]);
  });
  it('timing がなければイベントなし。時刻が決まっている面は面のイベントをそのまま使う', () => {
    expect(partSwitchEvents({ type: 'switch' }, none)).toEqual([]);
    const events = { switch: [{ t: 1, closed: true }] };
    expect(partSwitchEvents({ type: 'switch', timing: { start: 1, flips: [2] } }, { switchEvents: events })).toEqual(events.switch);
    expect(partSwitchEvents({ type: 'resistor' }, none)).toEqual([]);
  });
  it('boardToNetlist: 時刻を決められる面では部品の timing から付ける', () => {
    let b = addPart(EMPTY_BOARD, { type: 'switch', x: 0, y: 0, timing: { start: 0, flips: [1] } });
    b = addPart(b, { type: 'switch', x: 0, y: 2 });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 0, y: 0 }], probes: [] });
    const [s1, s2] = netlist.elements;
    expect(s1.kind === 'switch' && s1.events).toEqual([{ t: 1, closed: true }]);
    expect(s2.kind === 'switch' && s2.events).toEqual([]);
  });
});

describe('面の側', () => {
  it('switchEvents を持つ面は時刻が決まっている', () => {
    expect(isTimingLocked(getStage(5))).toBe(true);
    expect(isTimingLocked(getStage(12))).toBe(false);
    expect(constraintsOf(getStage(12)).durationS).toBe(getStage(12).durationS);
  });
  it('時刻を決められる面ではスイッチに既定の timing が付き、決まっている面では付かない', () => {
    const free = placeCheck(EMPTY_BOARD, withoutKit(getStage(12)), 'switch', 3, 3); // 面 12 の部品セットにスイッチはない
    expect(free.ok && free.board.parts[0].timing).toEqual(defaultTiming(getStage(12).durationS));
    const locked = placeCheck(EMPTY_BOARD, getStage(5), 'switch', 3, 3);
    expect(locked.ok && locked.board.parts[0].timing).toBeUndefined();
  });
  it('validateStage: 時刻が決まっている面の reference に timing があれば拒否する', () => {
    const raw = JSON.parse(JSON.stringify(getStage(5))) as { reference: { parts: Record<string, unknown>[] } };
    expect(() => validateStage(raw)).not.toThrow();
    const sw = raw.reference.parts.find((p) => p.type === 'switch');
    if (!sw) throw new Error('面 5 の想定解にスイッチがありません');
    sw.timing = { start: 0, flips: [1] };
    expect(() => validateStage(raw)).toThrow(/timing/);
  });
});

describe('switchMarks(時刻を決められる面)', () => {
  it('部品の timing から縦線を作る。最初の状態(t = 0)は線にしない', () => {
    const stage = getStage(12);
    let b = addPart(EMPTY_BOARD, { type: 'switch', x: 0, y: 0, timing: { start: 1, flips: [1, 2] } });
    expect(switchMarks(stage, b)).toEqual([
      { t: 1, label: 'スイッチ 開' },
      { t: 2, label: 'スイッチ 閉' },
    ]);
    b = addPart(b, { type: 'spdt', x: 0, y: 3, timing: { start: 0, flips: [1.5] } });
    expect(switchMarks(stage, b)).toEqual([
      { t: 1, label: 'S1 開' },
      { t: 1.5, label: 'S2 → 下' },
      { t: 2, label: 'S1 閉' },
    ]);
    expect(switchMarks(stage)).toEqual([]);
  });
});

describe('セーブの往復', () => {
  const board: BoardState = {
    parts: [
      { id: 'p1', type: 'switch', x: 1, y: 2, rot: 0, timing: { start: 1, flips: [0.5, 1.2] } },
      { id: 'p2', type: 'spdt', x: 5, y: 2, rot: 90, timing: { start: 0, flips: [] } },
    ],
    wires: [],
  };
  const saved = (b: BoardState) => applyClear(createInitialSave(), 1, { clear: true, precision: true, cost: false }, b).save;

  it('timing を持つ盤面を保存して読み戻すと同じ', () => {
    const back = importSave(exportSave(saved(board)));
    expect(back.stages[1].lastBoard).toEqual(board);
  });
  it('timing のない古いセーブの盤面もそのまま読める', () => {
    const plain: BoardState = { parts: [{ id: 'p1', type: 'switch', x: 1, y: 2, rot: 0 }], wires: [] };
    expect(parseSave(JSON.parse(exportSave(saved(plain))))?.stages[1].lastBoard).toEqual(plain);
  });
  it('形が不正な timing を含む盤面のセーブは不正', () => {
    const bad = (timing: unknown, type = 'switch'): unknown => {
      const raw = JSON.parse(exportSave(saved(board))) as { stages: Record<string, { lastBoard: { parts: Record<string, unknown>[] } }> };
      raw.stages['1'].lastBoard.parts[0] = { id: 'p1', type, x: 1, y: 2, rot: 0, timing };
      return raw;
    };
    expect(parseSave(bad({ start: 1, flips: [1, 1] }))).toBeNull();
    expect(parseSave(bad({ start: 3, flips: [] }))).toBeNull();
    expect(parseSave(bad({ start: 0, flips: [0.03] }))).toBeNull();
    expect(parseSave(bad({ start: 0, flips: [] }, 'resistor'))).toBeNull();
  });
});
