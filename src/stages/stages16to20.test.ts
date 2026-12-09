// 面 16〜20(T52): 想定解の合格・仕様値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { removePart, removeWire, withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { getTarget } from './target';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);

const wire = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

const addWires = (board: BoardState, ...wires: Wire[]): BoardState => ({ ...board, wires: [...board.wires, ...wires] });

const notPassed = (stage: StageDef, board: BoardState): number => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
  return ev.judge?.error ?? Infinity;
};

/** 時刻 t の目標(200 点を線形に補間)。 */
const targetAt = (stage: StageDef, t: number): number => {
  const s = getTarget(stage).samples[0];
  const pos = (t / stage.durationS) * (s.length - 1);
  const i = Math.min(Math.floor(pos), s.length - 2);
  return s[i] + (s[i + 1] - s[i]) * (pos - i);
};

describe('面 16〜20 の想定解', () => {
  for (const id of [16, 17, 18, 19, 20]) {
    it(`面 ${id}: 想定解は issues なし・passed・星 3 つ・ショートなし`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.short).toBe(false);
      expect(ev.sim?.spark).toBeNull();
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    });
  }

  it('面 16〜20 は部品セットの面で、練習の面 16 だけ debut を持つ', () => {
    expect([16, 17, 18, 19, 20].map((id) => getStage(id).kit !== undefined && getStage(id).limits === undefined)).toEqual([true, true, true, true, true]);
    expect(getStage(16).kit).toEqual({ resistor: { count: 1, values: [100] }, inductor: { count: 2, values: [1, 10] } });
    expect(getStage(16).debut).toEqual({ 'inductor:10': 1, 'resistor:100': 1 });
  });

  it('参照コスト: 面 16 = 45、17 = 40、18 = 75、19 = 70、20 = 260', () => {
    expect([16, 17, 18, 19, 20].map((id) => getTarget(getStage(id)).referenceCost)).toEqual([45, 40, 75, 70, 260]);
  });

  it('時間刻み: 面 17 は 5e-4、LC の面 18・19 は 1e-4、面 16・20 は既定', () => {
    expect([16, 17, 18, 19, 20].map((id) => getStage(id).dtS)).toEqual([undefined, 0.0005, 0.0001, 0.0001, undefined]);
  });

  it('面 19 の信号源は 4 Hz・2 V に 50 Hz・1 V が混ざった波', () => {
    const src = getStage(19).fixedParts.find((p: PlacedPart) => p.type === 'acSource');
    expect(src?.params).toEqual({ amplitude: 2, hz: 4, extra: { amplitude: 1, hz: 50 } });
  });
});

describe('面 16〜20 の仕様値', () => {
  it('面 16: 0.5 s までは 0、τ = 0.1 s で 50 mA に近づく', () => {
    const stage = getStage(16);
    expect(Math.abs(targetAt(stage, 0.45))).toBeLessThan(1e-4);
    expect(targetAt(stage, 0.6) / 0.05).toBeCloseTo(1 - Math.exp(-1), 1);
    expect(targetAt(stage, 1.5)).toBeCloseTo(0.05, 3);
  });

  it('面 17: 1 s までは約 90 mA、切れた後はなめらかに減って 0 に近づく', () => {
    const stage = getStage(17);
    expect(targetAt(stage, 0.99)).toBeCloseTo(0.09, 2);
    const after = targetAt(stage, 1.05);
    expect(after).toBeGreaterThan(0.02);
    expect(after).toBeLessThan(0.09);
    expect(Math.abs(targetAt(stage, 1.99))).toBeLessThan(0.005);
  });

  it('面 18: 0.5 s 直前で 5 V、その後は負まで揺れる(約 5 Hz)', () => {
    const stage = getStage(18);
    expect(targetAt(stage, 0.49)).toBeCloseTo(5, 1);
    const s = getTarget(stage).samples[0];
    expect(Math.min(...s)).toBeLessThan(-2.5);
    // 0.5 s 以降に 0 V を下向きに横切る回数(5 Hz なら 1 s で 4〜5 回。減衰で終わりは小さい)
    let crossings = 0;
    for (let i = 68; i < s.length; i++) if (s[i - 1] > 0 && s[i] <= 0) crossings++;
    expect(crossings).toBeGreaterThanOrEqual(3);
  });

  it('面 20: 目標の平均は 4.4〜4.7 V、想定解のリップルは 0.05 V 以下', () => {
    const stage = getStage(20);
    const avg = getTarget(stage).average ?? NaN;
    expect(avg).toBeGreaterThan(4.4);
    expect(avg).toBeLessThan(4.7);
    expect(evaluateBoard(stage, solution(stage)).judge?.ripple ?? Infinity).toBeLessThanOrEqual(0.05);
  });
});

describe('面 16〜20 の通らないこと', () => {
  it('面 16: 100 Ω だけ(インダクタなし)は passed でない', () => {
    const stage = getStage(16);
    const board = addWires(removePart(solution(stage), 'p2'), wire('w9', [10, 7], [10, 9]));
    expect(notPassed(stage, board)).toBeGreaterThan(0.1);
  });

  it('面 17: 何も足さないと passed でなく、火花が出る', () => {
    const stage = getStage(17);
    const board = removeWire(removePart(solution(stage), 'p1'), 'w1');
    notPassed(stage, board);
    const spark = evaluateBoard(stage, board).sim?.spark;
    expect(spark?.t).toBeCloseTo(1, 3);
    expect(spark?.volts ?? 0).toBeGreaterThan(1000);
  });

  it('面 18: インダクタなし(b → 100 Ω → GND)は passed でない', () => {
    const stage = getStage(18);
    const board = addWires(removePart(solution(stage), 'p2'), wire('w9', [9, 6], [7, 6]));
    expect(notPassed(stage, board)).toBeGreaterThan(0.05);
  });

  /** 面 19 の 1 H を抵抗 r に、100 µF を c に替えた RC 1 段。 */
  const rcOn19 = (r: number, c: number): BoardState => {
    const base = solution(getStage(19));
    return {
      ...base,
      parts: base.parts.map((p) => {
        if (p.id === 'p1') return { ...p, type: 'resistor', value: r };
        if (p.id === 'p2') return { ...p, value: c };
        return p;
      }),
    };
  };

  it('面 19: 配線だけ、RC 1 段の 100 Ω・100 µF と 10 Ω・1000 µF は passed でない', () => {
    const stage = withoutKit(getStage(19)); // 部品セットにない抵抗の値も確かめるので、部品セットを外す
    const wireOnly = addWires(removeWire(removeWire(removePart(removePart(solution(stage), 'p1'), 'p2'), 'w2'), 'w3'), wire('w9', [6, 7], [11, 7]));
    expect(notPassed(stage, wireOnly)).toBeGreaterThan(0.1);
    expect(notPassed(stage, rcOn19(100, 1e-4))).toBeGreaterThan(0.1);
    expect(notPassed(stage, rcOn19(10, 1e-3))).toBeGreaterThan(0.05);
  });

  it('面 19: 抵抗 1 本(10〜910 Ω)とコンデンサ 1 個(10〜1000 µF)の RC はどれも passed でない', () => {
    const stage = withoutKit(getStage(19));
    const e24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
    const e6 = [10, 15, 22, 33, 47, 68];
    const rs = [1, 10].flatMap((k) => e24.map((b) => b * k));
    const cs = [...[1e-6, 1e-5].flatMap((k) => e6.map((b) => b * k)), 1e-3];
    let best = Infinity;
    for (const r of rs) {
      for (const c of cs) {
        // τ が 2 ms 未満は 50 Hz をほとんど弱めず、0.2 s を超えると 4 Hz も弱まるので、その間だけ調べる
        if (r * c < 0.002 || r * c > 0.2) continue;
        const ev = evaluateBoard(stage, rcOn19(r, c));
        expect(ev.judge?.passed, `${r} Ω・${c} F`).toBe(false);
        best = Math.min(best, ev.judge?.error ?? Infinity);
      }
    }
    expect(best).toBeGreaterThan(0.05);
  }, 30_000); // 全数を調べるので、並列の実行では 5 秒を超えることがある

  it('面 20: 面 10 の想定解(1000 µF + 330 µF)は passed でない', () => {
    const stage = withoutKit(getStage(20));
    const board = withFixedParts(stage.fixedParts, getStage(10).reference);
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.ripple ?? 0).toBeGreaterThan(0.1);
  });
});
