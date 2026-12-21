// ワールド 14 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import { partTerminalCurrents } from '../../board/wireFlow';
import { nearestStepIndex } from '../../judge/judge';
import { evaluateBoard } from '../../stages/evaluate';
import { explainOf, explainStage } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { evalExpr, parseExpr } from '../expr';
import { figureBoard } from '../figure';
import { spectrumFigureData } from '../spectrum';
import { simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

/** 想定解(部品を外す・値を替える)の波と、部品の電流 [mA] */
function run(stageId: number, change: Pick<ExplainChange, 'remove' | 'set'> = {}) {
  const stage = explainStage(stageId)!;
  const board = figureBoard(stage, { kind: 'circuit', stage: stageId, show: 'reference', ...change });
  const ev = evaluateBoard(stage, board);
  const { sim } = ev;
  if (!sim) throw new Error(ev.issues.join());
  const values = (label: string): number[] => Array.from(simSeries(stage, ev, sim, label).values);
  const slice = (label: string, from: number, to: number): number[] => values(label).slice(nearestStepIndex(sim.times, from), nearestStepIndex(sim.times, to));
  return {
    slice,
    at: (label: string, t: number): number => values(label)[nearestStepIndex(sim.times, t)]!,
    /** t [s] からの 4 ミリ秒(440 Hz の 1 周期より長い)の、山の高さ */
    peak: (label: string, t: number): number => Math.max(...slice(label, t, t + 0.004)),
    /** 高さ hz の成分の振幅(範囲は 440 Hz の 11 周期) */
    amp: (label: string, hz: number, from = 0.1): number => {
      const v = slice(label, from, from + 0.025);
      const dt = sim.times[1]! - sim.times[0]!;
      let [re, im] = [0, 0];
      v.forEach((x, i) => {
        re += x * Math.cos(2 * Math.PI * hz * i * dt);
        im += x * Math.sin(2 * Math.PI * hz * i * dt);
      });
      return (2 * Math.hypot(re, im)) / v.length;
    },
    mA: (id: string, t: number) => Math.max(...partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim, nearestStepIndex(sim.times, t)).map(Math.abs)) * 1000,
  };
}

describe('id 105〜108(ステージ 114〜117): 波の形を変える', () => {
  it('id 105: はじめの山は 1.6 V → 4.9 V。2 倍で 3.2 V、5.3 倍で 8.5 V', () => {
    const ref = run(105);
    expect(ref.at('入力', 0.00016)).toBeCloseTo(1.62, 1);
    expect(ref.at('OUT', 0.00016)).toBeCloseTo(4.85, 1);
    expect(ref.mA('p3', 0.00016)).toBeCloseTo(0.16, 2);
    expect(run(105, { set: { p2: 10000 } }).peak('OUT', 0)).toBeCloseTo(3.2, 1);
    expect(run(105, { set: { p3: 4700 } }).peak('OUT', 0)).toBeCloseTo(8.5, 1);
  });
  it('id 106: 山の高さの表と、1 kΩ の電流 8.2 mA。100 Ω ではオペアンプが熱くなる', () => {
    const ref = run(106);
    for (const [t, input, a, out] of [[0, 1.62, 8.99, 0.78], [0.1, 0.4, 4.38, 0.74], [0.2, 0.14, 1.5, 0.71], [0.3, 0.05, 0.55, 0.55]] as const) {
      expect(ref.peak('入力', t)).toBeCloseTo(input, 1);
      expect(ref.peak('A', t)).toBeCloseTo(a, 1);
      expect(ref.peak('OUT', t)).toBeCloseTo(out, 1);
    }
    expect(ref.mA('p4', 0.00008)).toBeCloseTo(8.2, 1);
    expect(ref.mA('p5', 0.00008)).toBeGreaterThan(8); // 山は左、谷は右のダイオード
    expect(ref.mA('p6', 0.00172)).toBeGreaterThan(8);
    expect(explainTry(106, { set: { p4: 100 } }).warnings.join()).toContain('f2 が熱くなります');
  });
  it('id 107: OUT は 入力 ± 約 0.7 V。弱くなると 11 倍。1 本外すと谷が −9 V', () => {
    const ref = run(107);
    for (const t of [0.00016, 0.10024]) expect(ref.at('OUT', t) - ref.at('入力', t)).toBeCloseTo(0.7, 1);
    expect(ref.at('OUT', 0.00212) - ref.at('入力', 0.00212)).toBeCloseTo(-0.7, 1);
    expect(ref.peak('OUT', 0)).toBeCloseTo(2.3, 1);
    expect(ref.peak('OUT', 0.1)).toBeCloseTo(1.1, 1);
    expect(ref.mA('p5', 0.00016)).toBeGreaterThan(0.1);
    expect(ref.mA('p4', 0.00212)).toBeGreaterThan(0.1);
    expect(ref.peak('OUT', 0.5) / ref.peak('入力', 0.5)).toBeCloseTo(11, 0);
    expect(Math.min(...run(107, { remove: ['p4'] }).slice('OUT', 0, 0.01))).toBeCloseTo(-9, 1);
  });
  it('id 108: 残る割合は 440 Hz が 83%、1320 Hz が 45%、2200 Hz が 30%', () => {
    const ref = run(108);
    for (const [hz, share] of [[440, 0.83], [1320, 0.45], [2200, 0.3]] as const) {
      expect(Math.abs(ref.amp('OUT', hz) / ref.amp('ファズ', hz) - share)).toBeLessThan(0.015);
    }
    expect(ref.amp('ファズ', 440)).toBeCloseTo(0.9, 1);
    expect(ref.peak('OUT', 0.1)).toBeCloseTo(0.7, 1);
    expect(Math.abs(run(108, { set: { p1: 10000 } }).peak('OUT', 0.1) - 0.35)).toBeLessThan(0.03);
    expect(Math.abs(run(108, { set: { p2: 1e-6 } }).peak('OUT', 0.1) - 0.17)).toBeLessThan(0.02);
  });
});

describe('id 112(ステージ 118): バケツリレー', () => {
  it('2.5 ミリ秒の 0.92 V が、7.5 ミリ秒に OUT へ出る。遅れは 2 段で約 2.5、4 段で約 7.5 ミリ秒', () => {
    const ref = run(112);
    expect(ref.at('2 段目', 0.0035)).toBeCloseTo(0.92, 1);
    expect(ref.at('2 段目', 0.006)).toBeCloseTo(0.92, 1);
    expect(ref.at('SIG の波', 0.006)).toBeCloseTo(2.05, 1);
    expect(ref.at('3 段目', 0.006)).toBeCloseTo(0.92, 1);
    expect(ref.at('OUT', 0.007)).toBeCloseTo(0, 1);
    expect(ref.at('OUT', 0.0085)).toBeCloseTo(0.92, 1);
    // 20 Hz の成分の位相のずれを時間に直す
    const delayMs = (label: string): number => {
      const v = ref.slice(label, 0.05, 0.15);
      let [s, c] = [0, 0];
      v.forEach((x, i) => {
        const p = (2 * Math.PI * 2 * i) / v.length;
        s += x * Math.sin(p);
        c += x * Math.cos(p);
      });
      return (Math.atan2(-c, s) / (2 * Math.PI * 20)) * 1000;
    };
    expect(delayMs('2 段目')).toBeCloseTo(2.5, 0);
    expect(delayMs('OUT')).toBeCloseTo(7.5, 0);
  });
});

describe('id 109〜111(ステージ 119〜121): 時間をずらして重ねる', () => {
  /** 解説の山の高さの図(式)が、シミュレータの山と合うか */
  function plotMatches(stageId: number, label: string, change: Pick<ExplainChange, 'set'>, times: readonly number[]): void {
    const compare = explainOf(stageId)!.cards.flatMap((c) => c.compare ?? []).find((c) => c.label === label);
    if (compare?.figure.kind !== 'plot') throw new Error(`${label} の図がありません`);
    const expr = parseExpr(compare.figure.curves[0]!.y);
    const r = run(stageId, change);
    for (const t of times) expect(Math.abs(evalExpr(expr, { x: t + 1e-6 }) - r.peak('OUT', t)), `${label} ${t} 秒`).toBeLessThan(0.05);
  }
  it('id 109: 山の高さの図の式が、想定解・47 kΩ・0.1 秒のどれとも合う', () => {
    const times = [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.8];
    plotMatches(109, '想定解', {}, times);
    plotMatches(109, '47 kΩ', { set: { p3: 47000 } }, times);
    plotMatches(109, '0.1 秒', { set: { p2: 0.1 } }, times);
    const ref = run(109);
    expect(ref.at('OUT', 0.00016)).toBeCloseTo(0.81, 2);
    expect(ref.at('OUT', 0.30016)).toBeCloseTo(0.82, 2);
  });
  it('id 110: 山は 0.81 → 0.45 → 0.23 → 0.12 V。図の式が、戻す量 0.5・約 0.8・約 0.2 と合う', () => {
    const times = [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1];
    plotMatches(110, '0.5', {}, times);
    plotMatches(110, '約 0.8', { set: { p1: 47000 } }, times);
    plotMatches(110, '約 0.2', { set: { p2: 47000 } }, times);
    const ref = run(110);
    [0.81, 0.45, 0.23, 0.12].forEach((v, i) => expect(Math.abs(ref.peak('OUT', 0.2 * i) - v)).toBeLessThan(0.006));
  });
  it('id 111: 0.1 秒後の響きの山は約 0.08 V。コンデンサを外すと 2200 Hz が約 5 倍', () => {
    const ref = run(111);
    const none = run(111, { remove: ['p3', 'p8', 'p13', 'p18'] });
    expect(ref.peak('OUT2', 0.1)).toBeCloseTo(0.08, 1);
    expect(none.amp('OUT2', 2200) / ref.amp('OUT2', 2200)).toBeGreaterThan(4);
    expect(none.amp('OUT2', 2200) / ref.amp('OUT2', 2200)).toBeLessThan(6);
  });
});

describe('id 144(ステージ 128): 1 オクターブ上', () => {
  /** 図と同じ、0〜0.3 秒の 440 Hz の倍音ごとの振幅 */
  const amps = (probe: string, change: Pick<ExplainChange, 'remove' | 'set'> = {}): number[] =>
    spectrumFigureData(explainStage(144)!, { kind: 'spectrum', stage: 144, show: 'reference', probe, fundamental: 440, harmonics: 4, fromS: 0, ...change }).amps;
  it('ローパスの後は 440 Hz が 33%、880 Hz が 17%、1320 Hz が 12% 残る', () => {
    const [input, tone] = [amps('入力'), amps('丸めた波')];
    [0.317, 0.116, 0.064].forEach((v, i) => expect(input[i]).toBeCloseTo(v, 2));
    [0.33, 0.17, 0.12].forEach((v, i) => expect(Math.abs(tone[i]! / input[i]! - v)).toBeLessThan(0.01));
  });
  it('折り返すと 880 Hz が 440 Hz の約 5 倍。C なしでは 440 Hz のほうが大きい', () => {
    const out = amps('OUT');
    expect(out[1]).toBeCloseTo(0.045, 2);
    expect(Math.abs(out[1]! / out[0]! - 4.9)).toBeLessThan(0.3);
    const none = amps('OUT', { remove: ['p8'] });
    expect(none[0]).toBeCloseTo(0.114, 2);
    expect(none[1]).toBeCloseTo(0.074, 2);
  });
  it('図の時刻: 0.11 V はそのまま、−0.14 V は 0.14 V になる', () => {
    const r = run(144);
    for (const [t, v] of [[0.10096, 0.111], [0.10224, -0.142]] as const) {
      expect(r.at('丸めた波', t)).toBeCloseTo(v, 2);
      expect(r.at('OUT', t)).toBeCloseTo(Math.abs(v), 2);
    }
  });
});
