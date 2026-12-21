// ワールド 9 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState, Wire } from '../../board/model';
import { partTerminalCurrents } from '../../board/wireFlow';
import { nearestStepIndex } from '../../judge/judge';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { figureBoard } from '../figure';
import { simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

function line(stageId: number, label: string, change: ExplainChange = {}) {
  const found = explainTry(stageId, change).series.find((s) => s.label === label);
  if (!found) throw new Error(`${label} の値がありません`);
  return found;
}

/** 時刻 t の値 */
function at(stageId: number, label: string, t: number, change: ExplainChange = {}): number {
  return line(stageId, label, { ...change, atS: [t] }).at![0]!.value;
}

const swing = (s: { max: number; min: number }) => s.max - s.min;
const reference = (stageId: number): BoardState => figureBoard(getStage(stageId), { kind: 'circuit', stage: stageId, show: 'reference' });

/** 盤を計算して、OUT の最大・最小と、部品の最初の端子の電流 [mA](大きさ)を読む */
function measure(stage: StageDef, board: BoardState) {
  const ev = evaluateBoard(stage, board);
  const { sim } = ev;
  if (!sim) throw new Error(ev.issues.join());
  const out = simSeries(stage, ev, sim, 'OUT').values;
  return {
    out: (t: number) => out[nearestStepIndex(sim.times, t)]!,
    max: (from: number, to: number) => Math.max(...out.slice(nearestStepIndex(sim.times, from), nearestStepIndex(sim.times, to) + 1)),
    mA: (id: string, t: number) => Math.abs(partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim, nearestStepIndex(sim.times, t))[0]!) * 1000,
  };
}
const ref = (stageId: number) => measure(getStage(stageId), reference(stageId));

/** 山の先(正・負)の時刻 [s] */
const UP = 0.0042;
const DOWN = 0.0125;

describe('id 72〜74(ステージ 81〜83)', () => {
  it('id 72: 山は約 14 V、20:1 で約 7 V。入力と同じ向き', () => {
    expect(at(72, '入力', UP)).toBeCloseTo(141.4, 0);
    expect(at(72, 'OUT', UP)).toBeCloseTo(13.7, 1);
    expect(at(72, 'OUT', DOWN)).toBeCloseTo(-14.4, 1);
    expect(at(72, 'OUT', UP, { set: { p1: 20 } })).toBeCloseTo(6.9, 1);
  });
  it('id 73: 変わった直後は約 7.4 V、平らな間に約 0.8 V まで減る。一次の電流は約 9 mA から約 81 mA', () => {
    expect(at(73, 'OUT', 0.001)).toBeCloseTo(7.36, 1);
    expect(at(73, 'OUT', 0.24)).toBeCloseTo(0.83, 1);
    expect(at(73, 'OUT', 0.251)).toBeLessThan(-6);
    expect(line(73, 'OUT', { set: { p1: 10 } }).max).toBeCloseTo(0.89, 1);
    const r = ref(73);
    expect(r.mA('p1', 0.001)).toBeCloseTo(9, 0);
    expect(r.mA('p1', 0.24)).toBeCloseTo(80.8, 0);
  });
  it('id 74: 同じ瞬間に +14 V と −7 V、半周期あとに入れかわる', () => {
    expect(at(74, 'OUT1', UP)).toBeCloseTo(13.7, 1);
    expect(at(74, 'OUT2', UP)).toBeCloseTo(-6.9, 1);
    expect(at(74, 'OUT1', DOWN)).toBeCloseTo(-14.4, 1);
    expect(at(74, 'OUT2', DOWN)).toBeCloseTo(7.2, 1);
  });
});

describe('id 75・76(ステージ 84・85)', () => {
  it('id 75: 山は約 12.1 V と約 12.8 V。落ち着くと約 12.4 V(id 76 でコンデンサを外した値)。1 個外すと負の山が消える', () => {
    expect(at(75, 'OUT', UP)).toBeCloseTo(12.1, 1);
    expect(at(75, 'OUT', DOWN)).toBeCloseTo(12.76, 1);
    expect(line(76, 'OUT', { remove: ['p1'], fromS: 0.4 }).max).toBeCloseTo(12.45, 1);
    expect(at(75, 'OUT', UP, { remove: ['p4'] })).toBeCloseTo(12.1, 1);
    expect(at(75, 'OUT', DOWN, { remove: ['p4'] })).toBeCloseTo(0, 2);
    const r = ref(75);
    expect([r.mA('p2', UP), r.mA('p5', UP)].every((i) => i > 12)).toBe(true);
    expect([r.mA('p3', UP), r.mA('p4', UP)].every((i) => i < 0.01)).toBe(true);
  });
  it('id 75: 二次の下の端を GND につなぐと、片方の山しか出ない(どちらの端も GND につながない)', () => {
    const board = reference(75);
    const wires: Wire[] = [
      { id: 'g1', from: { x: 7, y: 8 }, to: { x: 10, y: 8 } },
      { id: 'g2', from: { x: 10, y: 8 }, to: { x: 10, y: 14 } },
    ];
    const r = measure(getStage(75), { ...board, wires: [...board.wires, ...wires] });
    expect(r.out(UP)).toBeGreaterThan(12);
    expect(r.out(DOWN)).toBeLessThan(1);
  });
  it('id 76: 約 11.4 V、揺れは約 0.09 V。100 µF は約 0.7 V、10 µF は約 5 V', () => {
    const base = line(76, 'OUT', { fromS: 0.5 });
    expect(base.mean).toBeCloseTo(11.4, 1);
    expect(swing(base)).toBeCloseTo(0.09, 1);
    expect(swing(line(76, 'OUT', { fromS: 0.5, set: { p1: 0.0001 } }))).toBeCloseTo(0.7, 1);
    expect(line(76, 'OUT', { fromS: 0.5, set: { p1: 0.00001 } }).min).toBeCloseTo(7.2, 1);
  });
  it('id 76: 山の先で二次から約 60 mA、コンデンサへ約 49 mA。満ちるまでの時間は容量で決まる', () => {
    const r = ref(76);
    expect(r.mA('d1', 0.5042)).toBeCloseTo(60.5, 0);
    expect(r.mA('p1', 0.5042)).toBeCloseTo(49, 0);
    expect(r.mA('p1', 0.502)).toBeCloseTo(11.3, 0);
    expect(at(76, 'OUT', 0.1)).toBeCloseTo(10, 1);
    expect(at(76, 'OUT', 0.3)).toBeGreaterThan(11.2);
    expect(at(76, 'OUT', 0.0208, { set: { p1: 0.0001 } })).toBeGreaterThan(11);
  });
});

describe('id 77〜79(ステージ 86〜88)', () => {
  it('id 77: 470 Ω の約 12.8 mA を、負荷 5.1 mA とツェナー約 7.7 mA で分ける。4.7 kΩ は約 2 V', () => {
    const r = ref(77);
    expect(r.mA('p1', 0.25)).toBeCloseTo(12.8, 1);
    expect(r.mA('p2', 0.25)).toBeCloseTo(7.7, 1);
    expect(r.mA('r1', 0.25)).toBeCloseTo(5.1, 1);
    expect(line(77, 'OUT', { fromS: 0.1, set: { p1: 4700 } }).mean).toBeCloseTo(2, 1);
  });
  it('id 78: ツェナーだけの回路(id 77 の想定解)だと、100 Ω をつないだあと約 1.75 V に落ちる', () => {
    const stage: StageDef = { ...getStage(78), kit: getStage(77).kit };
    const board = reference(78);
    const mine = new Set(getStage(78).reference.parts.map((p) => p.id));
    const myWires = new Set(getStage(78).reference.wires.map((w) => w.id));
    const zener = getStage(77).reference;
    const r = measure(stage, {
      ...board,
      parts: [...board.parts.filter((p) => !mine.has(p.id)), ...zener.parts],
      wires: [...board.wires.filter((w) => !myWires.has(w.id)), ...zener.wires],
    });
    expect(r.out(0.14)).toBeCloseTo(5.1, 1);
    expect(r.out(0.25)).toBeCloseTo(1.75, 1);
    expect(r.mA('p2', 0.25)).toBeCloseTo(0, 2);
  });
  it('id 78: 負荷の約 48 mA はトランジスタ、ベースは約 0.48 mA。10 kΩ だとツェナーの余りがなくなる', () => {
    const r = ref(78);
    expect(r.out(0.14)).toBeCloseTo(4.41, 1);
    expect(r.out(0.25)).toBeCloseTo(4.4, 1);
    expect(r.mA('r1', 0.25) + r.mA('r2', 0.25)).toBeCloseTo(48.4, 0);
    expect(r.mA('p3', 0.25)).toBeCloseTo(0.48, 1); // ベース
    expect(r.mA('p1', 0.25)).toBeCloseTo(4.1, 1);
    expect(r.mA('p2', 0.25)).toBeCloseTo(3.7, 1);
    expect(line(78, 'ならした電圧', { fromS: 0.2 }).mean - 4.4).toBeCloseTo(5, 0);
    expect(line(78, 'ならした電圧', { fromS: 0.195, toS: 0.205, set: { p1: 10000 } }).mean).toBeCloseTo(9.9, 0);
    expect(line(78, 'OUT', { fromS: 0.15, toS: 0.195, set: { p1: 10000 } }).min).toBeGreaterThan(4.38);
    const weak = line(78, 'OUT', { fromS: 0.2, set: { p1: 10000 } });
    expect(weak.min).toBeCloseTo(4.1, 1);
    expect(weak.max).toBeCloseTo(4.4, 1);
  });
  it('id 79: ベース約 5.8 V で OUT 約 5.1 V。10 µF は谷が約 1.5 V、20:1 は約 3〜4 V', () => {
    const points = [{ label: 'ベース', x: 15, y: 5 }];
    expect(line(79, 'ベース', { points, fromS: 0.2 }).mean).toBeCloseTo(5.83, 1);
    expect(line(79, 'OUT', { fromS: 0.2 }).mean).toBeCloseTo(5.13, 1);
    expect(line(79, 'ならした電圧', { fromS: 0.2, set: { p6: 0.00001 } }).min).toBeCloseTo(1.5, 1);
    const low = line(79, 'OUT', { fromS: 0.05, set: { p1: 20 } });
    expect(low.min).toBeGreaterThan(2.6);
    expect(low.max).toBeLessThan(4.2);
  });
});

describe('id 140(ステージ 94): 流れすぎを止める', () => {
  const E_OUT = (t: number, change: ExplainChange = {}) => at(140, 'E', t, change) - at(140, 'OUT', t, change);
  it('10 Ω の電圧は、ふだん約 0.4 V、ショートで約 0.7 V。OUT は約 4 V → 0.7 V → 4 V', () => {
    expect(E_OUT(0.2)).toBeCloseTo(0.4, 2);
    expect(E_OUT(0.5)).toBeCloseTo(0.7, 2);
    expect([0.2, 0.5, 0.9].map((t) => Number(at(140, 'OUT', t).toFixed(1)))).toEqual([4, 0.7, 4]);
  });
  it('ショートの間、1 kΩ の約 6.9 mA のうち約 6.2 mA を見張りが横取りし、OUT へは約 76 mA', () => {
    const r = ref(140);
    expect(r.mA('r1', 0.5)).toBeCloseTo(6.9, 1);
    expect(r.mA('q1', 0.5)).toBeCloseTo(0.69, 1); // 最初の端子 = ベース
    expect(r.mA('p2', 0.2)).toBeCloseTo(0, 3);
    expect(r.mA('r1', 0.5) - r.mA('q1', 0.5)).toBeCloseTo(6.2, 1);
    expect(r.mA('r2', 0.5) + r.mA('r3', 0.5)).toBeCloseTo(76.3, 0);
    expect(9 - at(140, 'E', 0.5)).toBeCloseTo(7.6, 1);
  });
  it('NPN なしは約 2.1 V・約 230 mA、22 Ω はふだんも約 3.6 V。10 Ω なしの直結は約 0.43 A でショートが焼ける', () => {
    expect(at(140, 'OUT', 0.5, { remove: ['p2'] })).toBeCloseTo(2.09, 1);
    expect(E_OUT(0.5, { remove: ['p2'] }) / 10).toBeCloseTo(0.229, 2);
    expect(at(140, 'OUT', 0.2, { set: { p1: 22 } })).toBeCloseTo(3.56, 1);
    const stage = getStage(140);
    const direct: Wire = { id: 'x', from: { x: 8, y: 3 }, to: { x: 14, y: 3 } };
    const board: BoardState = { ...reference(140), parts: reference(140).parts.filter((p) => p.fixed), wires: [...(stage.fixedWires ?? []), direct] };
    const r = measure(stage, board);
    expect(r.mA('r2', 0.5) + r.mA('r3', 0.5)).toBeCloseTo(432, -1);
    expect(evaluateBoard(stage, board).burned.map((b) => b.partId)).toContain('r3');
  });
});
