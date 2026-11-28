// ブラックボックスの面 44〜47(T107): 実験の例の OUT の値、正解の選択肢、中身を入れ替えたときの違い。
import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import type { PlacedPart } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withPlayerFixtures } from './types';
import type { StageDef } from './types';

const w = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

/** 実験の例の盤面から OUT(11,2)の電圧の波形を得る。inner は箱の中身(部品)の差し替え。 */
function outWave(stage: StageDef, board: BoardState = stage.reference as BoardState, inner?: PlacedPart[], point = '11,2'): { v: ArrayLike<number>; dt: number } {
  const s: StageDef = inner ? { ...stage, blackBox: { ...stage.blackBox!, parts: inner } } : stage;
  const ev = evaluateBoard(s, withPlayerFixtures(s, board));
  expect(ev.issues).toEqual([]);
  const node = ev.pointNodes?.[point];
  if (node === undefined || !ev.sim) throw new Error(`点 ${point} が読めません`);
  return { v: ev.sim.voltages[node], dt: s.dtS ?? 1e-3 };
}
const at = (r: { v: ArrayLike<number>; dt: number }, t: number): number => r.v[Math.round(t / r.dt)];
const last = (r: { v: ArrayLike<number> }): number => r.v[r.v.length - 1];
const res = (value: number): PlacedPart => ({ id: 'r1', type: 'resistor', x: 9, y: 5, rot: 90, value });
const cap = (value: number): PlacedPart => ({ id: 'c1', type: 'capacitor', x: 9, y: 5, rot: 90, value });
const close = (a: number, b: number, d = 0.01) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThan(d);

describe('ブラックボックスの面 44〜47 の共通', () => {
  for (const id of [44, 45, 46, 47]) {
    it(`面 ${id}: answer の判定・正解が 1 つ・想定解は箱に触れず、実験の OUT が動く`, () => {
      const stage = getStage(id);
      expect(stage.judge.type).toBe('answer');
      expect(stage.blackBox?.choices.filter((c) => c.correct)).toHaveLength(1);
      expect(stage.reference.parts.length).toBeGreaterThan(0);
      expect(stage.markers).toHaveLength(1);
      expect(stage.limits).toBeUndefined();
      expect(outWave(stage).v.length).toBeGreaterThan(10);
    });
  }
  it('順番: 44 は 4.7 kΩ・45 は 100 µF・46 は 2 から 1・47 は直列', () => {
    const correct = (id: number) => getStage(id).blackBox!.choices.find((c) => c.correct)!.label;
    expect(correct(44)).toBe('4.7 kΩ');
    expect(correct(45)).toBe('100 µF');
    expect(correct(46)).toContain('端子 2 から 1');
    expect(correct(47)).toBe('1 kΩ と 100 µF の直列');
    expect(getStage(47).blackBox?.measureBudget).toBe(4);
  });
});

describe('面 44「箱の中の抵抗」', () => {
  const stage = getStage(44);
  it('10 kΩ と箱で分圧: 1 kΩ 0.818・2.2 kΩ 1.623・4.7 kΩ 2.878・10 kΩ 4.5・22 kΩ 6.187 V', () => {
    const want: [number, number][] = [[1000, 0.818], [2200, 1.623], [4700, 2.878], [10000, 4.5], [22000, 6.187]];
    for (const [r, v] of want) close(last(outWave(stage, undefined, [res(r)])), v);
    close(last(outWave(stage)), 2.878);
  });
});

describe('面 45「箱の中のコンデンサ」', () => {
  const stage = getStage(45);
  /** 最初に 5 V の 63%(3.16 V)に届く時間。 */
  const reach = (value: number): number => {
    const r = outWave(stage, undefined, [cap(value)]);
    return Array.from(r.v).findIndex((v) => v >= 5 * 0.632) * r.dt;
  };
  it('10 µF は 0.010 s、100 µF は 0.098 s で 63% に届く', () => {
    close(reach(1e-5), 0.01, 0.003);
    close(reach(1e-4), 0.098, 0.01);
  });
  it('1000 µF は 0.45 s で 1.81 V までしか上がらず、1 kΩ は平らな 2.5 V', () => {
    close(at(outWave(stage, undefined, [cap(1e-3)]), 0.45), 1.81, 0.05);
    const flat = outWave(stage, undefined, [res(1000)]);
    close(at(flat, 0.3), 2.5);
    close(at(flat, 0.45), 2.5);
  });
});

describe('面 46「どっち向き?」', () => {
  const stage = getStage(46);
  it('実験の例(端子 1 に 1 kΩ)では OUT 9 V(流れない)', () => {
    close(last(outWave(stage)), 9);
  });
  it('向きを逆(端子 2 に 1 kΩ、端子 1 を GND)にすると端子 2 が 0.78 V', () => {
    const reversed: BoardState = {
      parts: [{ id: 'p1', type: 'resistor', x: 4, y: 7, rot: 0, value: 1000 }],
      wires: [w('w1', [2, 8], [2, 7]), w('w2', [2, 7], [4, 7]), w('w3', [6, 7], [8, 7]), w('w4', [8, 5], [1, 5]), w('w5', [1, 5], [1, 12])],
    };
    close(last(outWave(stage, reversed, undefined, '6,7')), 0.78, 0.02);
  });
  it('参考: 1→2 の向きなら最初の実験で 0.782 V、抵抗 1 kΩ なら 4.5 V、コンデンサなら 0.4 s で 8.83 V', () => {
    const diode = (rot: 90 | 270, y: number): PlacedPart => ({ id: 'd1', type: 'diode', x: 9, y, rot });
    close(last(outWave(stage, undefined, [diode(90, 5)])), 0.782, 0.02);
    close(last(outWave(stage, undefined, [res(1000)])), 4.5);
    close(at(outWave(stage, undefined, [cap(1e-4)]), 0.4), 8.83, 0.05);
  });
});

describe('面 47「ボス: 2 つ入っている」', () => {
  const stage = getStage(47);
  const series = (r: number, c: number): PlacedPart[] => [
    { id: 'r1', type: 'resistor', x: 9, y: 5, rot: 0, value: r },
    { id: 'c1', type: 'capacitor', x: 11, y: 5, rot: 90, value: c },
  ];
  it('t = 0.001・0.1・0.45 s の OUT: 直列 2.525・3.489・4.736 V', () => {
    const r = outWave(stage);
    close(at(r, 0.001), 2.525, 0.02);
    close(at(r, 0.1), 3.489, 0.02);
    close(at(r, 0.45), 4.736, 0.02);
  });
  it('10 kΩ + 10 µF の直列 4.554・4.818・4.992 V、1 kΩ だけは 2.5 V', () => {
    const r = outWave(stage, undefined, series(10000, 1e-5));
    close(at(r, 0.001), 4.554, 0.02);
    close(at(r, 0.1), 4.818, 0.02);
    close(at(r, 0.45), 4.992, 0.02);
    const only = outWave(stage, undefined, [{ id: 'r1', type: 'resistor', x: 9, y: 5, rot: 90, value: 1000 }]);
    close(at(only, 0.001), 2.5);
    close(at(only, 0.45), 2.5);
  });
});
