// ワールド 15 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState } from '../../board/model';
import { partTerminalCurrents } from '../../board/wireFlow';
import { nearestStepIndex } from '../../judge/judge';
import { evaluateBoard } from '../../stages/evaluate';
import { explainStage } from '../explain';
import type { ExplainChange } from '../explainTry';
import { figureBoard } from '../figure';
import { simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const span = (v: readonly number[]): number => Math.max(...v) - Math.min(...v);

/** 想定解(部品を外す・値を替える)の波と、部品の電流 [mA](端子 k から部品へ入る向きが +) */
function run(stageId: number, change: Pick<ExplainChange, 'remove' | 'set'> = {}, edit?: (b: BoardState) => BoardState) {
  const stage = explainStage(stageId)!;
  const drawn = figureBoard(stage, { kind: 'circuit', stage: stageId, show: 'reference', ...change });
  const board = edit ? edit(drawn) : drawn;
  const ev = evaluateBoard(stage, board);
  const { sim } = ev;
  if (!sim) throw new Error(ev.issues.join());
  const cut = (v: readonly number[], from: number, to: number): number[] => v.slice(nearestStepIndex(sim.times, from), nearestStepIndex(sim.times, to));
  const all = (label: string): number[] => Array.from(simSeries(stage, ev, sim, label).values);
  const current = (id: string, k: number, n: number): number => partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim, n)[k]! * 1000;
  return {
    at: (label: string, t: number): number => all(label)[nearestStepIndex(sim.times, t)]!,
    slice: (label: string, from: number, to: number): number[] => cut(all(label), from, to),
    mA: (id: string, t: number, k = 0): number => current(id, k, nearestStepIndex(sim.times, t)),
    mAs: (id: string, from: number, to: number, k = 0): number[] => cut(Array.from(sim.times, (_, n) => current(id, k, n)), from, to),
  };
}

// 落ち着いたあとの 10 周期
const [FROM, TO] = [0.19, 0.2] as const;
/** SW が高い間・低い間に分けた平均 */
const split = (v: readonly number[], sw: readonly number[], high: boolean): number => mean(v.filter((_, i) => sw[i]! > 5 === high));

describe('id 113・114(ステージ 122・123): 割合を作り、刻む', () => {
  it('id 113: +9 V の時間は REF 3 V で 2/3、4.5 V で半分、1.7 V で約 81%', () => {
    for (const [set, ref, duty] of [[{}, 3, 2 / 3], [{ p1: 10000 }, 4.5, 0.5], [{ p2: 4700 }, 1.71, 0.81]] as const) {
      const r = run(113, { set });
      expect(r.at('REF', 0.001)).toBeCloseTo(ref, 1);
      const out = r.slice('OUT', 0, 0.005);
      expect(Math.abs(out.filter((v) => v > 0).length / out.length - duty)).toBeLessThan(0.02);
    }
  });
  it('id 114: 入りで 8.9 V・89 mA、平均 2.9 V、FET には約 0.09 V。FET(N)では約 7 V まで', () => {
    const r = run(114);
    expect(r.at('合図', 0.00075)).toBeCloseTo(-9, 1);
    expect(r.at('OUT', 0.00075)).toBeCloseTo(8.9, 1);
    expect(r.mA('rl', 0.00075)).toBeCloseTo(89, 0);
    expect(r.at('OUT', 0.0003)).toBeCloseTo(0, 2);
    expect(mean(r.slice('OUT', 0, 0.005))).toBeCloseTo(2.9, 1);
    const n = run(114, {}, (b) => ({ ...b, parts: b.parts.map((p) => (p.id === 'p1' ? { ...p, type: 'nmos' as const } : p)) }));
    expect(Math.max(...n.slice('OUT', 0, 0.005))).toBeCloseTo(6.9, 1);
  });
});

describe('id 115・116(ステージ 124・125): ならす', () => {
  it('id 115: コイルは 12〜34 mA(47 mH で幅 47 mA)、負荷 23 mA、電源から平均 8 mA', () => {
    const r = run(115);
    const coil = r.mAs('p1', FROM, TO);
    expect(Math.min(...coil)).toBeCloseTo(12.5, 0);
    expect(Math.max(...coil)).toBeCloseTo(34.4, 0);
    expect(span(run(115, { set: { p1: 0.047 } }).mAs('p1', FROM, TO))).toBeCloseTo(46.8, 0);
    expect(mean(r.mAs('rl', FROM, TO))).toBeCloseTo(23.4, 0);
    expect(mean(r.mAs('q1', FROM, TO, 1))).toBeCloseTo(7.9, 0);
    const sw = r.slice('SW', FROM, TO);
    expect(split(sw, sw, true)).toBeCloseTo(9, 1);
    expect(split(sw, sw, false)).toBeCloseTo(-0.93, 1);
    expect(mean(r.slice('OUT', FROM, TO))).toBeCloseTo(2.34, 1);
    expect(r.mA('p1', 0.1959)).toBeCloseTo(34, 0); // 図の札
    expect(r.mA('p1', 0.1953)).toBeCloseTo(21.5, 0);
    expect(r.mA('p3', 0.1959)).toBeCloseTo(10.4, 0);
  });
  it('id 115: コンデンサなしで 1.3〜3.5 V、ダイオードなしで 0.5 V・SW は約 −280 V', () => {
    const noC = run(115, { remove: ['p3'] }).slice('OUT', FROM, TO);
    expect(Math.min(...noC)).toBeCloseTo(1.34, 1);
    expect(Math.max(...noC)).toBeCloseTo(3.48, 1);
    const noD = run(115, { remove: ['p2'] });
    expect(mean(noD.slice('OUT', FROM, TO))).toBeCloseTo(0.48, 1);
    expect(Math.abs(Math.min(...noD.slice('SW', FROM, TO)) + 280)).toBeLessThan(10);
  });
  it('id 116: OUT 2.94 V、切れの SW は −0.03 V。下の部品の熱は 15 mW → 0.6 mW、届く割合は 77% → 98%', () => {
    const results = ([[115, 'p1'], [116, 'l1']] as const).map(([id, coilId]) => {
      const r = run(id);
      const [sw, out, coil, src] = [r.slice('SW', FROM, TO), r.slice('OUT', FROM, TO), r.mAs(coilId, FROM, TO), r.mAs('q1', FROM, TO, 1)];
      const lower = mean(sw.map((v, i) => (v > 5 ? 0 : -v * coil[i]!))); // [mW]
      const load = mean(out.map((v) => v * v * 10));
      return { out: mean(out), low: split(sw, sw, false), lower, load, rate: load / (9 * mean(src)) };
    });
    const [diode, fet] = [results[0]!, results[1]!];
    expect(fet.out).toBeCloseTo(2.94, 1);
    expect(fet.low).toBeCloseTo(-0.03, 2);
    expect(diode.lower).toBeCloseTo(14.7, 0);
    expect(fet.lower).toBeCloseTo(0.6, 1);
    expect(diode.load).toBeCloseTo(54.6, 0);
    expect(fet.load).toBeCloseTo(86.4, 0);
    expect(diode.rate).toBeCloseTo(0.77, 1);
    expect(fet.rate).toBeCloseTo(0.98, 1);
  });
});

describe('id 117〜119(ステージ 126〜128): 上げる・マイナスにする', () => {
  it('id 117: 切れの SW 6.1 V、OUT 5.3 V。負荷 5.3 mA に乾電池 11 mA。FET なし 2.3 V、コンデンサなし 0〜16 V', () => {
    const r = run(117);
    const sw = r.slice('SW', FROM, TO);
    expect(split(sw, sw, true)).toBeCloseTo(6.1, 1);
    expect(mean(r.slice('OUT', FROM, TO))).toBeCloseTo(5.3, 1);
    expect(mean(r.mAs('rl', FROM, TO))).toBeCloseTo(5.3, 1);
    expect(mean(r.mAs('p1', FROM, TO))).toBeCloseTo(11.1, 0);
    expect(run(117, { remove: ['p2'] }).at('OUT', 0.197)).toBeCloseTo(2.28, 1);
    const noC = run(117, { remove: ['p4'] }).slice('OUT', FROM, TO);
    expect(Math.min(...noC)).toBeCloseTo(0, 1);
    expect(Math.abs(Math.max(...noC) - 16.2)).toBeLessThan(0.3);
  });
  it('id 118: 切れの SW −4.4 V、ダイオードで 1.2 V 下がり OUT −3.2 V。コイルは平均約 50 mA', () => {
    const r = run(118);
    const sw = r.slice('SW', FROM, TO);
    const low = split(sw, sw, false);
    const out = mean(r.slice('OUT', FROM, TO));
    expect(low).toBeCloseTo(-4.4, 1);
    expect(out).toBeCloseTo(-3.2, 1);
    expect(out - low).toBeCloseTo(1.2, 1);
    expect(Math.abs(mean(r.mAs('p1', FROM, TO)) - 48)).toBeLessThan(1);
  });
  it('id 119: 抵抗ごとの A と電流の表。100 Ω で 14 mA', () => {
    for (const [ohm, a, mA] of [[47, 7.6, 20.8], [100, 7.85, 14.3], [220, 8.08, 8.3]] as const) {
      const r = run(119, { set: { p4: ohm } });
      expect(mean(r.slice('A', 0.15, TO))).toBeCloseTo(a, 1);
      expect(mean(r.mAs('p4', 0.15, TO)) / mA).toBeCloseTo(1, 1);
    }
  });
});

describe('id 121・120(ステージ 129・130): 出力を見張る', () => {
  it('id 121: 重い負荷でも 5.00 V。流す電流は 5 → 111 mA、オペアンプは 0.05 → 1.1 mA。22 kΩ で 3.6 V', () => {
    const r = run(121);
    for (const [t, all, baseMA] of [[0.1, 5.25, 0.052], [0.2, 111.6, 1.1]] as const) {
      expect(r.at('OUT', t)).toBeCloseTo(5, 2);
      expect(-r.mA('q1', t, 2)).toBeCloseTo(all, 0);
      expect(r.mA('q1', t, 0)).toBeCloseTo(baseMA, 1);
    }
    expect(r.at('ベース', 0.1)).toBeCloseTo(5.7, 2);
    expect(r.at('ベース', 0.2)).toBeCloseTo(5.71, 2);
    expect(run(121, { set: { p2: 22000 } }).at('OUT', 0.1)).toBeCloseTo(3.64, 1);
  });
  it('id 120: REF は 5.0 → 7.6 V で、OUT は 5 V。下がった直後に約 3 V、0.05 秒後に約 4.8 V', () => {
    const r = run(120);
    for (const [from, to, ref] of [[0.12, 0.15, 5.04], [0.27, 0.299, 7.56]] as const) {
      expect(mean(r.slice('REF', from, to))).toBeCloseTo(ref, 1);
      expect(mean(r.slice('OUT', from, to))).toBeCloseTo(5, 1);
    }
    expect(Math.min(...r.slice('OUT', 0.15, 0.2))).toBeCloseTo(2.95, 1);
    expect(mean(r.slice('OUT', 0.198, 0.202))).toBeCloseTo(4.8, 1);
    expect(r.at('REF', 0.16)).toBeCloseTo(5.96, 1); // 図の札
    expect(r.at('FB', 0.16)).toBeCloseTo(2.2, 1);
  });
  it('id 120: 0.1 µF は約 7.5 V まで行き過ぎ、2.2 µF は 0.3 秒後も約 4.6 V', () => {
    expect(Math.max(...run(120, { set: { p5: 1e-7 } }).slice('OUT', 0, 0.02))).toBeCloseTo(7.5, 1);
    expect(mean(run(120, { set: { p5: 2.2e-6 } }).slice('OUT', 0.28, 0.299))).toBeCloseTo(4.55, 1);
  });
});

describe('id 145(ステージ 139): コイルなしでマイナスを作る', () => {
  const out = (change: Pick<ExplainChange, 'remove' | 'set'> = {}): number[] => run(145, change).slice('OUT', 0.095, 0.1);
  it('10 µF に約 8.3 V ためて −7.8 V まで下げ、OUT は約 −6.9 V・6.9 mA', () => {
    const r = run(145);
    expect(r.at('刻み', 0.0954) - r.at('つなぎ目', 0.0954)).toBeCloseTo(8.29, 1);
    expect(r.at('刻み', 0.0956)).toBeCloseTo(0, 1);
    expect(r.at('つなぎ目', 0.0956)).toBeCloseTo(-7.83, 1);
    expect(mean(out())).toBeCloseTo(-6.89, 1);
    expect(Math.abs(r.mA('r9', 0.0956))).toBeCloseTo(6.9, 1);
  });
  it('運ぶ側が 1 µF なら約 −3.3 V、ためる側が 10 µF なら約 −6.5〜−7.0 V', () => {
    expect(mean(out({ set: { p1: 1e-6 } }))).toBeCloseTo(-3.25, 1);
    const small = out({ set: { p4: 1e-5 } });
    expect(Math.min(...small)).toBeCloseTo(-6.97, 1);
    expect(Math.max(...small)).toBeCloseTo(-6.54, 1);
  });
  it('負荷 10 kΩ・100 Ω では約 −7.5 V・−3.7 V', () => {
    for (const [ohm, v] of [[10000, -7.52], [100, -3.74]] as const) {
      const r = run(145, {}, (b) => ({ ...b, parts: b.parts.map((p) => (p.id === 'r9' ? { ...p, value: ohm } : p)) }));
      expect(mean(r.slice('OUT', 0.095, 0.1))).toBeCloseTo(v, 1);
    }
  });
});
