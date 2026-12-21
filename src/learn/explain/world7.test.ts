// ワールド 7 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState, Wire } from '../../board/model';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import { explainOf, explainStage } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { parseExpr } from '../expr';
import { figureBoard } from '../figure';
import { plotSamples } from '../plot';
import { figureSim, simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

type Change = Pick<ExplainChange, 'set' | 'remove'>;

function line(stageId: number, label: string, change: ExplainChange = {}) {
  const found = explainTry(stageId, change).series.find((s) => s.label === label);
  if (!found) throw new Error(`${label} の値がありません`);
  return found;
}

/** 時刻 t の値 */
function at(stageId: number, label: string, t: number, change: ExplainChange = {}): number {
  return line(stageId, label, { ...change, atS: [t] }).at![0]!.value;
}

/** from より後の、hz の成分の振幅 */
function amplitudeOf(times: ArrayLike<number>, values: ArrayLike<number>, hz: number, from: number): number {
  let a = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < times.length; i++) {
    const t = times[i]!;
    if (t <= from + 1e-9) continue;
    a += values[i]! * Math.sin(2 * Math.PI * hz * t);
    b += values[i]! * Math.cos(2 * Math.PI * hz * t);
    n++;
  }
  return (2 * Math.hypot(a, b)) / n;
}

function amplitude(stageId: number, label: string, change: Change = {}, hz = 10): number {
  const s = explainStage(stageId)!;
  const { ev, sim } = figureSim(s, { kind: 'wave', stage: stageId, show: 'reference', ...change });
  return amplitudeOf(sim.times, simSeries(s, ev, sim, label).values, hz, 1);
}

/** 想定解から部品・配線を外し、配線を足した盤の OUT */
function rewired(stageId: number, gone: string[], added: Wire): { times: ArrayLike<number>; values: ArrayLike<number> } {
  const s = getStage(stageId);
  const ref = figureBoard(s, { kind: 'circuit', stage: stageId, show: 'reference', remove: gone.filter((id) => id.startsWith('p')) });
  const board: BoardState = { ...ref, wires: [...ref.wires.filter((w) => !gone.includes(w.id)), added] };
  const ev = evaluateBoard(s, board);
  if (!ev.sim) throw new Error(ev.issues.join());
  return { times: ev.sim.times, values: simSeries(s, ev, ev.sim, 'OUT').values };
}

describe('id 50・51(ステージ 57・58)', () => {
  it('id 50: 中心はベース約 1.75 V、OUT 約 4.1 V。下が 4.7 kΩ で約 7.8 V、39 kΩ で約 1.8 V', () => {
    expect(line(50, 'ベース', { fromS: 0.5 }).mean).toBeCloseTo(1.75, 1);
    expect(line(50, 'OUT', { fromS: 0.5 }).mean).toBeCloseTo(4.1, 1);
    expect(line(50, 'OUT', { fromS: 0.5, set: { p2: 4700 } }).mean).toBeCloseTo(7.8, 1);
    const full = line(50, 'OUT', { fromS: 0.5, set: { p2: 39000 } });
    expect(full.mean).toBeCloseTo(1.85, 1);
    expect(full.max - full.min).toBeLessThan(0.2);
    expect(line(50, 'OUT', { fromS: 0.5, remove: ['p1'] }).min).toBeCloseTo(9, 2);
  });
  it('id 51: 入力 7 V で OUT 約 5.7 V。負荷は約 5.7 mA、信号は約 0.057 mA', () => {
    expect(at(51, 'OUT', 0.125)).toBeCloseTo(5.73, 1); // 1 kΩ なので mA と同じ数
    expect((at(51, '入力', 0.125) - at(51, 'ベース', 0.125)) / 10).toBeCloseTo(0.057, 3);
    expect(at(51, 'ベース', 0.125) - at(51, 'OUT', 0.125)).toBeCloseTo(0.7, 1);
  });
});

describe('id 52・53(ステージ 59・60)', () => {
  it('id 52: 約 0.3 V。入口 1 µF で約 0.13 V、出口 1 µF で約 0.2 V、出口 100 µF は 0 V に戻りきらない', () => {
    expect(amplitude(52, 'OUT')).toBeCloseTo(0.305, 2);
    expect(amplitude(52, 'OUT', { set: { p1: 0.000001 } })).toBeCloseTo(0.13, 2);
    expect(amplitude(52, 'OUT', { set: { p2: 0.000001 } })).toBeCloseTo(0.205, 2);
    expect(line(52, 'コレクタ', { fromS: 1 }).mean).toBeCloseTo(4.1, 1);
    expect(line(52, 'OUT', { fromS: 1, set: { p2: 0.0001 } }).min).toBeGreaterThan(0.3);
  });
  it('id 53: 約 0.28 V。100 µF なしで約 0.16 V、10 µF で約 0.17 V。中心は約 3.8 V のまま', () => {
    expect(amplitude(53, 'OUT')).toBeCloseTo(0.28, 2);
    expect(amplitude(53, 'OUT', { remove: ['p3'] })).toBeCloseTo(0.162, 2);
    expect(amplitude(53, 'OUT', { set: { p3: 0.00001 } })).toBeCloseTo(0.168, 2);
    expect(line(53, 'コレクタ', { fromS: 1 }).mean).toBeCloseTo(3.8, 1);
    expect(line(53, 'コレクタ', { fromS: 1, remove: ['p3'] }).mean).toBeCloseTo(3.8, 1);
    expect(line(53, 'コレクタ', { fromS: 1, remove: ['p3'], set: { p2: 100 } }).min).toBeCloseTo(1.2, 1);
    expect(amplitude(53, '2 本の間')).toBeLessThan(amplitude(53, 'エミッタ') / 3);
  });
});

describe('id 54・55(ステージ 61・62)', () => {
  it('id 54: 1 段目は約 5 倍(0.1 V)、2 段目は約 0.58 V。間が 1 µF でも 100 µF なしでも約 0.34 V', () => {
    expect(amplitude(54, '1 段目')).toBeCloseTo(0.1, 2);
    expect(amplitude(54, '2 段目')).toBeCloseTo(0.576, 2);
    expect(amplitude(54, '2 段目', { set: { p1: 0.000001 } })).toBeCloseTo(0.337, 2);
    expect(amplitude(54, '2 段目', { remove: ['p8'] })).toBeCloseTo(0.339, 2);
    expect(line(54, '1 段目', { fromS: 1 }).mean).toBeCloseTo(3.8, 1);
  });
  it('id 55: 約 8.8 V と 0 V。LED は約 9.8 mA。100 kΩ では約 7.7 V', () => {
    expect(at(55, 'OUT', 0.75)).toBeCloseTo(8.8, 1);
    expect(at(55, 'OUT', 0.25)).toBeCloseTo(0, 2);
    expect(at(55, 'OUT', 0.75, { set: { p1: 100000 } })).toBeCloseTo(7.7, 1);
    const led = at(55, 'LED の上', 0.75, { points: [{ label: 'LED の上', x: 10, y: 8 }] });
    expect(((at(55, 'OUT', 0.75) - led) / 680) * 1000).toBeCloseTo(9.8, 1);
    expect(at(55, 'ベース', 0.75, { points: [{ label: 'ベース', x: 6, y: 4 }] })).toBeCloseTo(8.3, 1);
  });
});

describe('id 56(ステージ 63)', () => {
  it('ベースは入力の約 0.7 V 上と下。OUT は約 3 V、100 kΩ では約 0.76 V', () => {
    expect(at(56, '上のベース', 0.125) - at(56, '入力', 0.125)).toBeCloseTo(0.7, 1);
    expect(at(56, '入力', 0.125) - at(56, '下のベース', 0.125)).toBeCloseTo(0.7, 1);
    expect(line(56, 'OUT').max).toBeCloseTo(2.99, 1);
    expect(line(56, 'OUT', { set: { p1: 100000, p4: 100000 } }).max).toBeCloseTo(0.76, 2);
  });
  it('「直結」の図の式は、ベースを入力につないだ回路の計算と合う(山は約 2.3 V)', () => {
    const { times, values } = rewired(56, ['p1', 'p2', 'p3', 'p4'], { id: 'direct', from: { x: 6, y: 3 }, to: { x: 6, y: 7 } });
    const fig = explainOf(56)!.cards.flatMap((c) => c.compare ?? []).find((c) => c.label === '直結')!.figure;
    if (fig.kind !== 'plot') throw new Error('関数のグラフの図ではありません');
    const drawn = plotSamples(parseExpr(fig.curves[1]!.y), Array.from(times), {});
    drawn.forEach((y, i) => expect(Math.abs((y ?? NaN) - values[i]!)).toBeLessThan(0.03));
    expect(Math.max(...Array.from(values))).toBeCloseTo(2.3, 1);
  });
});

describe('id 57(ステージ 64)', () => {
  it('信号は約 0.69 V、雑音は約 0.17 V。100 Ω を 1 kΩ にすると信号は約 0.06 V', () => {
    expect(amplitude(57, 'OUT', {}, 2)).toBeCloseTo(0.687, 2);
    expect(amplitude(57, 'OUT', {}, 10)).toBeCloseTo(0.165, 2);
    expect(amplitude(57, 'OUT', { set: { p5: 1000, p6: 1000 } }, 2)).toBeCloseTo(0.063, 2);
    expect(amplitude(57, '入力 1', {}, 2)).toBeCloseTo(0.05, 3);
    expect(amplitude(57, '入力 1', {}, 10)).toBeCloseTo(0.5, 3);
  });
  it('まとめた点は約 −0.8 V。左の 4.7 kΩ は外しても OUT がほとんど変わらない', () => {
    expect(line(57, 'まとめた点', { fromS: 1, points: [{ label: 'まとめた点', x: 9, y: 8 }] }).mean).toBeCloseTo(-0.79, 1);
    expect(amplitude(57, 'OUT', { remove: ['p3'] }, 2)).toBeCloseTo(0.65, 1);
    expect(explainTry(57, { remove: ['p3'] }).judge?.passed).toBe(true);
  });
});

describe('id 58(ステージ 65)', () => {
  it('1 段目 約 0.18 V、2 段目 約 1.2 V、OUT 約 1.06 V', () => {
    expect(amplitude(58, '1 段目')).toBeCloseTo(0.178, 2);
    expect(amplitude(58, '2 段目')).toBeCloseTo(1.195, 2);
    expect(amplitude(58, 'OUT')).toBeCloseTo(1.064, 2);
    expect(line(58, '2 段目', { fromS: 1 }).mean).toBeCloseTo(4.3, 1);
  });
  it('100 µF なしで約 0.32 V。出口 1 µF では 2 段目が約 2.4 V でも OUT は約 0.49 V', () => {
    expect(amplitude(58, 'OUT', { remove: ['p8'] })).toBeCloseTo(0.323, 2);
    expect(amplitude(58, '2 段目', { set: { p9: 0.000001 } })).toBeCloseTo(2.38, 1);
    expect(amplitude(58, 'OUT', { set: { p9: 0.000001 } })).toBeCloseTo(0.486, 2);
  });
  it('2 段目をスピーカーにじかにつなぐと約 0.05 V', () => {
    const gone = ['p10', 'p11', 'p12', 'p13', 'p14', 'p15', 'w11', 'w12', 'w13', 'w14'];
    const { times, values } = rewired(58, gone, { id: 'direct', from: { x: 16, y: 5 }, to: { x: 19, y: 5 } });
    expect(amplitudeOf(times, values, 10, 1)).toBeCloseTo(0.05, 2);
  });
});

describe('id 138(ステージ 69)', () => {
  const mA = (t: number, change: Change = {}): number => at(138, '電流', t, change) * 1000;
  it('負荷が変わっても約 0.99 mA。X は約 8 V から約 3.3 V、ベースは約 0.7 V', () => {
    expect(mA(0.25)).toBeCloseTo(0.992, 2);
    expect(mA(0.75)).toBeCloseTo(0.992, 2);
    expect(at(138, 'X', 0.25)).toBeCloseTo(8, 1);
    expect(at(138, 'X', 0.75)).toBeCloseTo(3.34, 1);
    expect(at(138, 'ベース', 0.25, { points: [{ label: 'ベース', x: 5, y: 7 }] })).toBeCloseTo(0.7, 2);
  });
  it('左なしは約 8.8 → 1.5 mA、18 kΩ は約 0.45 mA のまま、3.9 kΩ は約 2 → 1.5 mA', () => {
    expect(mA(0.25, { remove: ['p1'] })).toBeCloseTo(8.8, 1);
    expect(mA(0.75, { remove: ['p1'] })).toBeCloseTo(1.54, 1);
    expect(mA(0.25, { set: { p3: 18000 } })).toBeCloseTo(0.45, 2);
    expect(mA(0.75, { set: { p3: 18000 } })).toBeCloseTo(0.45, 2);
    expect(mA(0.25, { set: { p3: 3900 } })).toBeCloseTo(2.09, 1);
    expect(mA(0.75, { set: { p3: 3900 } })).toBeCloseTo(1.54, 1);
  });
});
