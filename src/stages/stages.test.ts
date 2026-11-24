import { describe, expect, it } from 'vitest';
import { addPart, removePart, removeWire, setPartValue, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { allStages, getStage } from './index';
import { evaluateBoard } from './evaluate';
import { getTarget } from './target';
import { validateStage } from './validate';
import type { StageDef } from './types';
import stage02 from './data/stage02.json';
import stage03 from './data/stage03.json';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);
const close = (a: number, b: number, rel = 0.01): boolean => Math.abs(a - b) <= rel * Math.abs(b);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('ステージ定義の検証', () => {
  it('面 1〜5 がすべて validateStage を通り、id が 1..5 になる', () => {
    expect(allStages().map((s) => s.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('存在しない面は例外', () => {
    expect(() => getStage(99)).toThrow();
  });

  it('GND マーカーがない・2 つある定義は拒否する', () => {
    const noGnd = clone(stage02);
    noGnd.markers = noGnd.markers.filter((m) => m.label !== 'GND');
    expect(() => validateStage(noGnd)).toThrow(/GND/);
    const twoGnd = clone(stage02);
    twoGnd.markers.push({ label: 'GND', x: 0, y: 0 });
    expect(() => validateStage(twoGnd)).toThrow(/GND/);
  });

  it('盤面の外のマーカーは拒否する', () => {
    const bad = clone(stage02);
    bad.markers[0].x = 7;
    expect(() => validateStage(bad)).toThrow(/盤面の外/);
  });

  it('存在しないマーカーや電流計でないものを指すプローブは拒否する', () => {
    const noMarker = clone(stage02);
    noMarker.probes[0].marker = 'NOPE';
    expect(() => validateStage(noMarker)).toThrow(/NOPE/);
    const noAmmeter = clone(stage03);
    noAmmeter.probes[0].fixedPartId = 'zzz';
    expect(() => validateStage(noAmmeter)).toThrow(/電流計/);
  });

  it('fixed: true のない固定部品は拒否する', () => {
    const bad = clone(stage03);
    delete (bad.fixedParts[0] as { fixed?: boolean }).fixed;
    expect(() => validateStage(bad)).toThrow(/fixed/);
  });

  it('想定解に固定部品が入っていたら拒否する', () => {
    const bad = clone(stage03);
    bad.reference.parts.push({ ...bad.fixedParts[0], value: 1 });
    expect(() => validateStage(bad)).toThrow(/固定部品/);
  });

  it('想定解が上限・許される値を破ると拒否する', () => {
    const tooMany = clone(stage02);
    tooMany.limits.resistor = 1;
    expect(() => validateStage(tooMany)).toThrow(/想定解/);
    const badValue = clone(stage02);
    badValue.allowedValues = { battery: [5] };
    expect(() => validateStage(badValue)).toThrow(/想定解/);
  });

  it('型が違う値は理由つきで拒否する', () => {
    expect(() => validateStage(null)).toThrow();
    const bad = clone(stage02) as Record<string, unknown>;
    bad.durationS = 'x';
    expect(() => validateStage(bad)).toThrow(/durationS/);
  });
});

describe('目標波形の仕様値', () => {
  const last = (a: Float64Array): number => a[a.length - 1];

  it('面 1: 1.5 V', () => {
    const s = getTarget(getStage(1)).samples[0];
    expect(s).toHaveLength(200);
    expect(s.every((v) => close(v, 1.5))).toBe(true);
  });

  it('面 2: 3.0 V', () => {
    expect(getTarget(getStage(2)).samples[0].every((v) => close(v, 3.0))).toBe(true);
  });

  it('面 3: 10.0 mA', () => {
    expect(getTarget(getStage(3)).samples[0].every((v) => close(v, 0.01))).toBe(true);
  });

  it('面 4: OUT1 = 6.0 V、OUT2 = 4.5 V', () => {
    const [out1, out2] = getTarget(getStage(4)).samples;
    expect(out1.every((v) => close(v, 6.0))).toBe(true);
    expect(out2.every((v) => close(v, 4.5))).toBe(true);
  });

  it('面 5: t < 1 s で 0.01 V 未満、t > 1 s で 3.0 V', () => {
    const s = getTarget(getStage(5)).samples[0];
    for (let i = 0; i < s.length; i++) {
      const t = (i * 3) / (s.length - 1);
      if (t < 0.99) expect(Math.abs(s[i])).toBeLessThan(0.01);
      else if (t > 1.01) expect(close(s[i], 3.0)).toBe(true);
    }
    expect(close(last(s), 3.0)).toBe(true);
  });

  it('参照コスト: 面 1 = 10、面 2 = 20、面 3 = 20、面 4 = 25、面 5 = 40', () => {
    expect([1, 2, 3, 4, 5].map((id) => getTarget(getStage(id)).referenceCost)).toEqual([10, 20, 20, 25, 40]);
  });

  it('同じステージの getTarget は同じオブジェクトを返す(メモ化)', () => {
    expect(getTarget(getStage(2))).toBe(getTarget(getStage(2)));
  });
});

describe('想定解の評価', () => {
  for (const id of [1, 2, 3, 4, 5]) {
    it(`面 ${id}: 想定解は issues なし・passed・星 3 つ`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.short).toBe(false);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    });
  }

  it('固定部品を省いた盤面でも評価できる(面 3)', () => {
    const stage = getStage(3);
    const ev = evaluateBoard(stage, stage.reference);
    expect(ev.judge?.passed).toBe(true);
  });
});

describe('抜け道と上限', () => {
  it('面 2: 3 V の電池は issues が出る', () => {
    const stage = getStage(2);
    const board = setPartValue(solution(stage), 'p1', 3);
    const ev = evaluateBoard(stage, board);
    expect(ev.issues.length).toBeGreaterThan(0);
    expect(ev.judge).toBeNull();
    expect(ev.sim).toBeNull();
  });

  it('面 5: 3 V の電池は issues が出る', () => {
    const stage = getStage(5);
    const ev = evaluateBoard(stage, setPartValue(solution(stage), 'p1', 3));
    expect(ev.issues.length).toBeGreaterThan(0);
  });

  it('面 3: 910 Ω の抵抗は issues が出る', () => {
    const stage = getStage(3);
    const board = setPartValue(setPartValue(solution(stage), 'p2', 910), 'p3', 910);
    expect(evaluateBoard(stage, board).issues.length).toBeGreaterThan(0);
  });

  it('面 3: 1.8 kΩ を 1 本だけ(5 mA)は passed でない', () => {
    const stage = getStage(3);
    const board = removeWire(removePart(solution(stage), 'p3'), 'w2');
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.stars.clear).toBe(false);
  });

  it('面 5: スイッチを使わず直結すると passed でない', () => {
    const stage = getStage(5);
    const board = removePart(solution(stage), 'p2');
    const direct: BoardState = { ...board, wires: [...board.wires, { id: 'w9', from: { x: 3, y: 1 }, to: { x: 3, y: 3 } }] };
    const ev = evaluateBoard(stage, direct);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
  });

  it('面 2: 抵抗 3 本は上限超えで issues が出る', () => {
    const stage = getStage(2);
    const board = addPart(solution(stage), { type: 'resistor', x: 4, y: 7, value: 1000 });
    const ev = evaluateBoard(stage, board);
    expect(ev.issues.some((m) => m.includes('抵抗'))).toBe(true);
    expect(ev.judge).toBeNull();
  });

  it('面 2: 電池と抵抗だけで何もつながない盤面は passed でない', () => {
    const stage = getStage(2);
    const ev = evaluateBoard(stage, { parts: [], wires: [] });
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
  });
});
