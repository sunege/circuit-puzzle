// ワールド 13 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import { partTerminalCurrents } from '../../board/wireFlow';
import { nearestStepIndex } from '../../judge/judge';
import { evaluateBoard } from '../../stages/evaluate';
import { explainStage } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { figureBoard } from '../figure';
import { simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

/** 点・測定点 1 つの、範囲の最大・最小と、時刻 [s] ごとの値 */
function line(stageId: number, label: string, change: ExplainChange = {}) {
  const found = explainTry(stageId, change).series.find((s) => s.label === label);
  if (!found) throw new Error(`${label} の値がありません`);
  return { ...found, v: (found.at ?? []).map((a) => a.value) };
}

/** 想定解(部品を外す・値を替える)の波と、部品の電流 [mA] */
function run(stageId: number, change: Pick<ExplainChange, 'remove' | 'set'> = {}) {
  const stage = explainStage(stageId)!;
  const board = figureBoard(stage, { kind: 'circuit', stage: stageId, show: 'reference', ...change });
  const ev = evaluateBoard(stage, board);
  const { sim } = ev;
  if (!sim) throw new Error(ev.issues.join());
  const values = (label: string): number[] => Array.from(simSeries(stage, ev, sim, label).values);
  return {
    times: sim.times,
    values,
    /** from〜to [s] の部分 */
    slice: (label: string, from: number, to: number): number[] => values(label).slice(nearestStepIndex(sim.times, from), nearestStepIndex(sim.times, to)),
    mA: (id: string, t: number) => Math.max(...partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim, nearestStepIndex(sim.times, t)).map(Math.abs)) * 1000,
  };
}

/** 等間隔の値から、高さ hz の成分の振幅(範囲は周期の整数倍) */
function amp(values: readonly number[], dt: number, hz: number): number {
  let [re, im] = [0, 0];
  values.forEach((v, i) => {
    re += v * Math.cos(2 * Math.PI * hz * i * dt);
    im += v * Math.sin(2 * Math.PI * hz * i * dt);
  });
  return (2 * Math.hypot(re, im)) / values.length;
}

describe('id 98(ステージ 107): 通す割合で掛ける', () => {
  const ref = run(98);
  it('X を通す割合は、Y = 1.5 V で約 3 割、4.2 V で約 8 割', () => {
    for (const [t, share] of [[0.045, 0.3], [0.125, 0.83]] as const) {
      const n = ref.slice('N', t - 0.001, t + 0.001); // 刻みの 4 周期
      expect(n.filter((v) => v > 2).length / n.length).toBeCloseTo(share, 1);
      expect(ref.slice('Y', t, t + 0.0001)[0]).toBeCloseTo(share * 5, 1);
    }
    const out = ref.slice('OUT', 0.0442, 0.0458);
    expect(out.reduce((a, v) => a + v, 0) / out.length).toBeCloseTo(1.2, 1);
  });
  it('刻みのギザギザ(2 kHz)は、ローパスを 1 kΩ にすると 4 倍より大きくなる', () => {
    const ripple = (r: ReturnType<typeof run>) => amp(r.slice('OUT', 0.07, 0.085), 1e-5, 2000);
    expect(ripple(run(98, { set: { p4: 1000 } })) / ripple(ref)).toBeGreaterThan(4);
  });
});

describe('id 99〜101(ステージ 108〜110): 鍵盤の形', () => {
  it('id 99: 約 8.2 V まで上がり、0.1 秒で約 37%。抵抗を替えると約 4.5 V', () => {
    const env = line(99, 'ENV', { atS: [0.055, 0.35, 0.4, 0.45] });
    expect(env.max).toBeCloseTo(8.18, 1);
    expect(env.v[0]).toBeCloseTo(3.5, 1);
    expect(env.v[2]).toBeCloseTo(5.0, 1);
    expect(env.v[3]! / env.v[1]!).toBeCloseTo(0.37, 1);
    expect(line(99, 'OUT').max).toBeCloseTo(4.1, 1);
    const ref = run(99);
    expect(ref.mA('p1', 0.055)).toBeCloseTo(5.5, 1);
    expect(ref.mA('p3', 0.4)).toBeCloseTo(0.5, 1);
    expect(line(99, 'ENV', { set: { p1: 10000 } }).max).toBeCloseTo(4.5, 1);
    expect(line(99, 'ENV', { set: { p3: 1000 } }).max).toBeCloseTo(4.5, 1);
    expect(line(99, 'ENV', { remove: ['p3'] }).last).toBeCloseTo(9, 1);
  });
  it('id 100: 約 9 V に跳ね、0.1 秒後に約 3.3 V。1 kΩ と 10 µF は、10 kΩ と 1 µF と同じ形', () => {
    const atS = [0.051, 0.06, 0.07, 0.15];
    const env = line(100, 'ENV', { atS });
    expect(env.max).toBeCloseTo(9, 1);
    expect(env.v[0]).toBeCloseTo(8.9, 1);
    expect(env.v[3]).toBeCloseTo(3.3, 1);
    const [r, c] = [line(100, 'ENV', { atS, set: { p2: 1000 } }), line(100, 'ENV', { atS, set: { p1: 1e-6 } })];
    expect(r.v[1]).toBeCloseTo(3.3, 1);
    r.v.forEach((v, i) => expect(v).toBeCloseTo(c.v[i]!, 2));
  });
  it('id 101: とげ約 7.3 V、離す直前約 4.8 V。抵抗なしは約 2.4 V、コンデンサなしは約 4.5 V', () => {
    const atS = [0.052, 0.349, 0.397];
    const env = line(101, 'ENV', { atS });
    expect(env.max).toBeCloseTo(7.3, 1);
    expect(env.v[0]).toBeCloseTo(7.3, 1);
    expect(env.v[1]).toBeCloseTo(4.8, 1);
    expect(env.v[2]! / env.v[1]!).toBeCloseTo(0.37, 1);
    expect(line(101, 'ENV', { atS, remove: ['p1'] }).v[1]).toBeCloseTo(2.4, 1);
    expect(line(101, 'ENV', { atS, remove: ['p2'] }).max).toBeCloseTo(4.5, 1);
  });
});

describe('id 102〜104(ステージ 111〜113): ゆらす・たたく・鐘', () => {
  it('id 102: Y は 4.3〜7.7 V(音は約 2.2〜3.8 V)、LFO 側 10 kΩ で 2〜7 V', () => {
    const y = line(102, 'Y');
    expect(y.max).toBeCloseTo(7.67, 1);
    expect(y.min).toBeCloseTo(4.33, 1);
    const ref = run(102);
    expect(Math.max(...ref.slice('OUT', 0.045, 0.055))).toBeCloseTo(3.8, 1);
    expect(Math.max(...ref.slice('OUT', 0.145, 0.155))).toBeCloseTo(2.2, 1);
    const same = line(102, 'Y', { set: { p2: 10000 } });
    expect(same.max).toBeCloseTo(7, 1);
    expect(same.min).toBeCloseTo(2, 1);
    expect(line(102, 'Y', { remove: ['p1'] }).min).toBeCloseTo(-5, 1);
  });
  it('id 103: 約 130 Hz で、はじめは約 2.8 V。0.05 秒後の山は約 1/3、2.2 kΩ は 5 回ほどで消える', () => {
    const ref = run(103);
    const out = ref.values('OUT');
    const from = nearestStepIndex(ref.times, 0.05);
    const ups = out.flatMap((v, i) => (i > from && out[i - 1]! < 0 && v >= 0 ? [ref.times[i]!] : []));
    expect(Math.abs(4 / (ups[4]! - ups[0]!) / 130 - 1)).toBeLessThan(0.02);
    expect(Math.max(...out)).toBeCloseTo(2.8, 1);
    expect(line(103, 'OUT', { atS: [0.0538] }).v[0]).toBeCloseTo(-2.5, 1);
    const late = (r: ReturnType<typeof run>, t: number) => Math.max(...r.slice('OUT', t - 0.004, t + 0.004));
    expect(late(ref, 0.1) / 2.8).toBeGreaterThan(0.25);
    expect(late(ref, 0.1) / 2.8).toBeLessThan(0.38);
    expect(late(run(103, { set: { p3: 2200 } }), 0.0885) / 2.8).toBeLessThan(0.08);
    expect(late(run(103, { remove: ['p3'] }), 0.1) / 2.8).toBeGreaterThan(0.6);
  });
  it('id 104: A × B は 180 Hz と 1060 Hz だけで、440 Hz と 620 Hz は残らない。形は 0.22 秒で約 3.3 V', () => {
    const ring = run(104).slice('A × B', 0.1, 0.15); // 20 Hz の 1 周期
    expect(amp(ring, 2e-5, 180)).toBeCloseTo(4.05, 1);
    expect(amp(ring, 2e-5, 1060)).toBeCloseTo(4.05, 1);
    expect(amp(ring, 2e-5, 440)).toBeLessThan(0.01);
    expect(amp(ring, 2e-5, 620)).toBeLessThan(0.01);
    expect(line(104, 'ENV', { atS: [0.27] }).v[0]).toBeCloseTo(3.3, 1);
    expect(line(104, 'ENV', { atS: [0.097], set: { p4: 4700 } }).v[0]).toBeCloseTo(3.3, 1);
  });
});
