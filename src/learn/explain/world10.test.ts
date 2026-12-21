// ワールド 10 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState, PlacedPart, Wire } from '../../board/model';
import { partTerminalCurrents } from '../../board/wireFlow';
import { nearestStepIndex } from '../../judge/judge';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import { explainStage } from '../explain';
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
const at = (stageId: number, label: string, t: number, change: ExplainChange = {}): number => line(stageId, label, { ...change, atS: [t] }).at![0]!.value;

const reference = (stageId: number): BoardState => figureBoard(getStage(stageId), { kind: 'circuit', stage: stageId, show: 'reference' });
const wire = (id: string, x1: number, y1: number, x2: number, y2: number): Wire => ({ id, from: { x: x1, y: y1 }, to: { x: x2, y: y2 } });

/** 想定解の盤を計算して、OUT と、部品の端子の電流 [mA] を読む */
function measure(stageId: number, edit: (b: BoardState) => BoardState = (b) => b) {
  const stage = getStage(stageId);
  const board = edit(reference(stageId));
  const ev = evaluateBoard(stage, board);
  const { sim } = ev;
  if (!sim) throw new Error(ev.issues.join());
  const part = (id: string): PlacedPart => board.parts.find((p) => p.id === id)!;
  // 大きさがいちばん大きい端子(トランジスタはエミッタ、オペアンプは出力)
  const mA = (id: string, n: number): number => Math.max(...partTerminalCurrents(part(id), sim, n).map(Math.abs)) * 1000;
  const steps = Array.from(sim.times, (_, i) => i);
  return {
    out: Array.from(simSeries(stage, ev, sim, 'OUT').values),
    times: Array.from(sim.times),
    burned: ev.burned.map((b) => b.partId),
    mA: (id: string, t: number) => mA(id, nearestStepIndex(sim.times, t)),
    meanMA: (id: string) => steps.reduce((sum, i) => sum + mA(id, i), 0) / steps.length,
  };
}

/** 500 Hz の声の、正の山・0 V・負の山の時刻 [s] */
const UP = 0.0005;
const ZERO = 0.001;
const DOWN = 0.0015;

describe('id 80・81(ステージ 89・90)', () => {
  it('id 80: スピーカーの電流は約 117 mA', () => {
    expect(measure(80).mA('sp1', 0.0002)).toBeCloseTo(117.4, 0);
    expect(at(80, 'OUT', 0.0002)).toBeGreaterThan(0.9);
    expect(at(80, 'OUT', 0.0007)).toBeLessThan(-0.9);
  });
  it('id 81: 21 倍で 1.05 V。4.7 kΩ で約 0.29 V、逆に置くと約 0.053 V。オペアンプの電流は約 0.05 mA', () => {
    expect(line(81, 'OUT').max).toBeCloseTo(1.05, 2);
    expect(line(81, 'OUT', { set: { p2: 4700 } }).max).toBeCloseTo(0.285, 2);
    expect(line(81, 'OUT', { set: { p2: 1000, p3: 20000 } }).max).toBeCloseTo(0.0525, 3);
    expect(measure(81).mA('p1', UP)).toBeCloseTo(0.05, 3);
  });
});

describe('id 82(ステージ 91)', () => {
  it('ベースは約 1.76 V と約 0.32 V、OUT は約 1.03 V', () => {
    expect(at(82, '上のベース', UP)).toBeCloseTo(1.757, 2);
    expect(at(82, '下のベース', UP)).toBeCloseTo(0.32, 2);
    expect(at(82, 'オペアンプの出力', UP)).toBeCloseTo(1.05, 2);
    expect(at(82, 'OUT', UP)).toBeCloseTo(1.032, 2);
  });
  it('スピーカーへ行くのは 254 mA と 125 mA の差。音がないときも約 190 mA が流れる', () => {
    const r = measure(82);
    expect([r.mA('p1', UP), r.mA('p2', UP), r.mA('sp1', UP)].map(Math.round)).toEqual([254, 125, 129]);
    expect([r.mA('p1', DOWN), r.mA('p2', DOWN), r.mA('sp1', DOWN)].map(Math.round)).toEqual([125, 254, 129]);
    expect(r.mA('p1', ZERO)).toBeCloseTo(190, -1);
    expect(r.mA('b1', ZERO)).toBeCloseTo(191.5, -1);
    expect(r.mA('sp1', ZERO)).toBeCloseTo(0, 3);
    expect(r.mA('p3', UP)).toBeCloseTo(3.28, 1);
  });
  it('10 kΩ は約 ±0.62 V で止まり、220 Ω は約 1.8 A でトランジスタが焼ける', () => {
    expect(line(82, 'OUT', { set: { p3: 10000, p4: 10000 } }).max).toBeCloseTo(0.619, 2);
    const r = measure(82, (b) => ({ ...b, parts: b.parts.map((p) => (p.id === 'p3' || p.id === 'p4' ? { ...p, value: 220 } : p)) }));
    expect(r.mA('p1', ZERO) / 1000).toBeCloseTo(1.8, 1);
    expect(r.burned).toEqual(expect.arrayContaining(['p1', 'p2']));
  });
  it('オペアンプを直接つなぐと、平均約 82 mA で焼ける', () => {
    const fixed = new Set(getStage(82).fixedWires?.map((w) => w.id));
    const r = measure(82, (b) => ({ ...b, parts: b.parts.filter((p) => p.fixed), wires: [...b.wires.filter((w) => fixed.has(w.id)), wire('d', 5, 8, 12, 8)] }));
    expect(r.meanMA('sp1')).toBeCloseTo(82, 0);
    expect(r.burned).toContain('op1');
  });
});

describe('id 83・84(ステージ 92・93)', () => {
  it('id 83: オペアンプが約 1.76 V を出して OUT は 1.05 V。片方だけが開き、0 V では電池の電流も 0', () => {
    expect(at(83, 'オペアンプの出力', UP)).toBeCloseTo(1.763, 2);
    expect(at(83, 'OUT', UP)).toBeCloseTo(1.05, 2);
    const r = measure(83);
    expect(r.mA('p4', UP)).toBeCloseTo(131.3, 0);
    expect(r.mA('p5', UP)).toBeCloseTo(0, 3);
    expect(r.mA('p5', DOWN)).toBeCloseTo(131.3, 0);
    expect(r.mA('op1', UP)).toBeCloseTo(1.3, 1);
    expect(r.mA('b1', ZERO)).toBeCloseTo(0, 3);
  });
  it('id 83: オペアンプの出力から戻すと、解説の式(0.7 V 分の平らな所)と重なる', () => {
    const r = measure(83, (b) => ({ ...b, wires: [...b.wires.filter((w) => !['w5', 'w6', 'w7'].includes(w.id)), wire('a', 4, 6, 5, 6), wire('b', 5, 6, 5, 7)] }));
    expect(Math.max(...r.out)).toBeCloseTo(0.35, 1);
    r.times.forEach((t, i) => {
      const v = 1.05 * Math.sin(2 * Math.PI * 500 * t);
      expect(Math.abs(r.out[i]! - (v + (Math.abs(v - 0.7) - Math.abs(v + 0.7)) / 2))).toBeLessThan(0.03);
    });
  });
  it('id 84: つまみ 0.3・0.5・1 で、OUT は 0.63・1.05・2.1 V', () => {
    const peak = (setting: number) => Math.max(...measure(84, (b) => ({ ...b, parts: b.parts.map((p) => (p.id === 'p1' ? { ...p, setting } : p)) })).out);
    expect(peak(0.3)).toBeCloseTo(0.63, 2);
    expect(peak(0.5)).toBeCloseTo(1.05, 2);
    expect(peak(1)).toBeCloseTo(2.1, 2);
  });
  it('id 84: スピーカーに並べて 1 kΩ を足しても、OUT は変わらない(負帰還が補う)', () => {
    const r = measure(84, (b) => ({ ...b, parts: [...b.parts, { id: 'x', type: 'resistor', x: 14, y: 8, rot: 90, value: 1000 }], wires: [...b.wires, wire('a', 12, 8, 14, 8), wire('b', 14, 10, 14, 12)] }));
    expect(Math.max(...r.out)).toBeCloseTo(0.63, 2);
  });
});

describe('id 85(ステージ 94)', () => {
  it('ハムだけの瞬間は + も − も約 0.476 V で OUT は 0 V、声の山では差の 0.05 V が 1 V になる', () => {
    const points = [{ label: '+', x: 4, y: 8 }, { label: '−', x: 4, y: 6 }];
    expect(at(85, 'マイクの線', 0.005)).toBeCloseTo(0.5, 3);
    expect(at(85, '+', 0.005, { points })).toBeCloseTo(0.476, 3);
    expect(at(85, '−', 0.005, { points })).toBeCloseTo(0.476, 3);
    expect(at(85, 'OUT', 0.005)).toBeCloseTo(0, 2);
    expect(at(85, 'マイクの線', UP)).toBeCloseTo(0.128, 3);
    expect(at(85, 'もう 1 本の線', UP)).toBeCloseTo(0.078, 3);
    expect(at(85, 'OUT', UP)).toBeCloseTo(1, 2);
    expect(measure(85).mA('sp1', UP)).toBeCloseTo(125, 0);
  });
  it('片方だけ 10 kΩ だとハムが約 0.45 V 残り、両方なら声が 10 倍で出る', () => {
    expect(at(85, 'OUT', 0.005, { set: { p3: 10000 } })).toBeCloseTo(-0.454, 2);
    expect(at(85, 'OUT', 0.005, { set: { p3: 10000, p5: 10000 } })).toBeCloseTo(0, 2);
    expect(line(85, 'OUT', { set: { p3: 10000, p5: 10000 } }).max).toBeCloseTo(0.5, 2);
  });
});

describe('id 141(ステージ 100): 両側から押す', () => {
  it('A が ±1.47 V のとき B は逆向き。スピーカーの電流は約 367 mA(8 Ω)で、オペアンプは約 100 分の 1', () => {
    for (const [t, a] of [[UP, 1.47], [DOWN, -1.47]] as const) {
      expect(at(141, 'A', t)).toBeCloseTo(a, 2);
      expect(at(141, 'B', t)).toBeCloseTo(-a, 2);
    }
    const stage = getStage(141);
    const board = reference(141);
    const { sim } = evaluateBoard(stage, board);
    const mA = (id: string, t: number): number => Math.max(...partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim!, nearestStepIndex(sim!.times, t)).map(Math.abs)) * 1000;
    expect(mA('sp1', UP)).toBeCloseTo(367, 0);
    expect(mA('sp1', UP) / 1000 * 8).toBeCloseTo(2.94, 2);
    expect(mA('p3', UP)).toBeCloseTo(3.64, 1);
    expect(mA('p1', UP)).toBeCloseTo(0.147, 2);
    // 斜めに通る: A が + なら左の NPN と右の PNP、− なら右の NPN と左の PNP
    expect([mA('q1', UP), mA('p5', UP), mA('p4', DOWN), mA('q2', DOWN)].every((i) => i > 360)).toBe(true);
    expect([mA('q2', UP), mA('p4', UP), mA('p5', DOWN), mA('q1', DOWN)].every((i) => i < 0.01)).toBe(true);
  });
});

describe('id 142(ステージ 102): 刻みで鳴らす', () => {
  const stage = explainStage(142)!;
  /** 0.002 秒からの、トランジスタ 2 個とスピーカーの平均の電力 [W]。out はトランジスタのエミッタの点 */
  function power(s: StageDef, board: BoardState, out: string) {
    const ev = evaluateBoard(s, board);
    const { sim } = ev;
    if (!sim) throw new Error(ev.issues.join());
    const v = simSeries(s, ev, sim, out).values;
    const speaker = simSeries(s, ev, sim, 'OUT').values;
    const amp = (id: string, n: number): number => Math.max(...partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim, n).map(Math.abs));
    let [heat, sound, count] = [0, 0, 0];
    for (let n = nearestStepIndex(sim.times, 0.002); n < sim.times.length; n += 5) {
      heat += amp('p2', n) * (9 - v[n]!) + amp('p3', n) * (v[n]! + 9);
      sound += speaker[n]! ** 2 / 8;
      count++;
    }
    return { heat: heat / count, sound: sound / count };
  }
  it('OUT は約 ±2.6 V。C なしは約 ±3.6 V、10 mH は約 ±0.7 V', () => {
    const max = (change: ExplainChange = {}) => line(142, 'OUT', { fromS: 0.002, ...change }).max;
    expect(max()).toBeCloseTo(2.57, 1);
    expect(max({ remove: ['p5'] })).toBeCloseTo(3.65, 1);
    expect(max({ set: { p4: 0.01 } })).toBeCloseTo(0.7, 1);
    const top = line(142, 'OUT', { fromS: 0.0025, toS: 0.0026 });
    expect((top.max - top.min) / 2).toBeCloseTo(0.19, 1);
  });
  it('NPN にかかるのは、刻みが + なら約 0.8 V、− なら約 18.7 V。どちらも NPN が流す', () => {
    const r = measure(142);
    expect(9 - at(142, '刻み', 0.002505)).toBeCloseTo(0.75, 1);
    expect(r.mA('p2', 0.002505)).toBeCloseTo(473, -1);
    expect(9 - at(142, '刻み', 0.00252)).toBeCloseTo(18.7, 1);
    expect(r.mA('p2', 0.00252)).toBeCloseTo(347, -1);
    expect(r.mA('p3', 0.00252)).toBeCloseTo(0, 3);
  });
  it('熱は平均約 1.5 W。同じ音量のプッシュプル(出力から − へ戻す)は約 1.3 W', () => {
    const ref = reference(142);
    const d = power(stage, ref, '刻み');
    expect(d.heat).toBeCloseTo(1.46, 1);
    const louder: StageDef = { ...stage, fixedParts: stage.fixedParts.map((p) => (p.id === 'v1' ? { ...p, params: { ...p.params!, amplitude: Math.sqrt(16 * d.sound) } } : p)) };
    const board: BoardState = {
      ...ref,
      parts: ref.parts.filter((p) => p.id !== 'p4' && p.id !== 'p5').map((p) => louder.fixedParts.find((f) => f.id === p.id) ?? p),
      wires: [...ref.wires.filter((w) => !['w1', 'w2', 'w8', 'w9'].includes(w.id)), wire('l1', 13, 7, 20, 7), wire('l2', 8, 6, 8, 3), wire('l3', 8, 3, 15, 3), wire('l4', 15, 3, 15, 7)],
    };
    const linear = power(louder, board, 'OUT');
    expect(linear.sound).toBeCloseTo(d.sound, 2);
    expect(linear.heat).toBeCloseTo(1.29, 1);
  });
});
