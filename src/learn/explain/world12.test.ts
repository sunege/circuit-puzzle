// ワールド 12 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { BoardState, PlacedPart } from '../../board/model';
import { partTerminalCurrents } from '../../board/wireFlow';
import { nearestStepIndex } from '../../judge/judge';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import { cardFigures } from '../validateExplain';
import { explainOf } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { evalExpr, parseExpr } from '../expr';
import { figureBoard } from '../figure';
import { spectrumFigureData } from '../spectrum';
import { figureStage } from '../figureStage';
import type { PlotFigure, SpectrumFigure } from '../types';
import { simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

/** 落ち着いたあと(12 ms から)の最大・最小・平均 */
function line(stageId: number, label: string, change: ExplainChange = {}) {
  const found = explainTry(stageId, { fromS: 0.012, ...change }).series.find((s) => s.label === label);
  if (!found) throw new Error(`${label} の値がありません`);
  return found;
}

/** 想定解の盤を変えて計算し、OUT の高さ [Hz]・最大と、部品の電流 [mA] を読む */
function measure(stage: StageDef, edit: (p: PlacedPart) => PlacedPart = (p) => p) {
  const ref = figureBoard(stage, { kind: 'circuit', stage: stage.id, show: 'reference' });
  const board: BoardState = { ...ref, parts: ref.parts.map(edit) };
  const ev = evaluateBoard(stage, board);
  const { sim } = ev;
  if (!sim) throw new Error(ev.issues.join());
  const out = Array.from(simSeries(stage, ev, sim, 'OUT').values);
  const from = nearestStepIndex(sim.times, 0.012);
  const ups = out.flatMap((v, i) => (i > from && out[i - 1]! < 0 && v >= 0 ? [sim.times[i]!] : []));
  return {
    hz: (ups.length - 1) / (ups[ups.length - 1]! - ups[0]!),
    max: Math.max(...out.slice(from)),
    mA: (id: string, t: number) => Math.max(...partTerminalCurrents(board.parts.find((p) => p.id === id)!, sim, nearestStepIndex(sim.times, t)).map(Math.abs)) * 1000,
  };
}

const pot = (id: string, setting: number, value?: number) => (p: PlacedPart): PlacedPart => (p.id === id ? { ...p, setting, value: value ?? p.value } : p);

const plotOf = (stageId: number): PlotFigure => {
  const fig = explainOf(stageId)!.cards.flatMap(cardFigures).find((f) => f.kind === 'plot');
  if (fig?.kind !== 'plot') throw new Error('グラフがありません');
  return fig;
};

/** 250 Hz の何倍かごとの振幅 [V](1 倍から) */
function amps(stageId: number, probe: string, change: { remove?: string[]; set?: Record<string, number> } = {}): number[] {
  const fig: SpectrumFigure = { kind: 'spectrum', stage: stageId, show: 'reference', probe, fundamental: 250, harmonics: 9, fromS: 0.012, ...change };
  return spectrumFigureData(figureStage(fig), fig).amps;
}

describe('id 92・93(ステージ 101・102): 音の高さ', () => {
  it('id 92: 13 kΩ で約 385 Hz・0.69 mA、4.7 kΩ で約 1090 Hz。三角波はどちらも約 ±4.5 V', () => {
    const r = measure(getStage(92));
    expect(r.hz).toBeCloseTo(385, -0.5);
    for (const t of [0.0143, 0.013]) for (const id of ['p1', 'p2']) expect(r.mA(id, t)).toBeCloseTo(0.69, 2);
    expect(measure(getStage(92), (p) => (p.id === 'p1' ? { ...p, value: 4700 } : p)).hz / 1090).toBeCloseTo(1, 1);
    expect(line(92, '三角波').max).toBeCloseTo(4.5, 1);
    expect(line(92, '三角波', { set: { p1: 4700 } }).max).toBeCloseTo(4.4, 1);
  });
  it('id 93: グラフの 2 本の線が、シミュレータの高さと合う(刻みのぶん 2% まで)', () => {
    const fig = plotOf(93);
    const cases: [number, number, number][] = [[0, 0, 10000], [0, 0.15, 10000], [0, 0.5, 10000], [0, 1, 10000], [1, 0.015, 100000], [1, 1, 100000]];
    const { kit, ...stage } = getStage(93); // 部品セットの外の組み合わせも測るため外す
    expect(kit?.pot?.values).toEqual([10000, 100000]);
    const long = { ...stage, durationS: 0.12 };
    for (const [i, setting, ohm] of cases) {
      const theory = evalExpr(parseExpr(fig.curves[i]!.y), { x: setting });
      expect(Math.abs(measure(long, pot('p1', setting, ohm)).hz / theory - 1)).toBeLessThan(0.02);
    }
    expect(measure(getStage(93)).hz).toBeCloseTo(fig.marks![0]!.y!, 0);
  });
});

describe('id 94・95(ステージ 103・104): 音色', () => {
  it('id 94: 比べる電圧は約 2.5 V。2 倍の音が約 5.7 V、3 倍が約 2.8 V', () => {
    expect(line(94, '比べる電圧').mean).toBeCloseTo(2.52, 2);
    const a = amps(94, 'OUT');
    expect(a[1]).toBeCloseTo(5.73, 1);
    expect(a[2]).toBeCloseTo(2.76, 1);
  });
  it('id 94: 「0 V」の図(可変抵抗なし)は、電池を外して − を GND につないだ波と同じ', () => {
    const none = explainTry(94, { remove: ['p2'] });
    const gnd = explainTry(94, { removeWires: ['w2'] });
    expect(none.series.find((s) => s.label === '比べる電圧')!.max).toBeCloseTo(0, 3);
    expect(none.judge!.error).toBeCloseTo(gnd.judge!.error, 4);
    for (const i of [1, 3, 5, 7]) expect(amps(94, 'OUT', { remove: ['p2'] })[i]).toBeLessThan(0.05);
  });
  it('id 95: 1・3・5 倍が 6.4・2.1・1.3 V から 5.1・0.9・0.3 V へ。22 kΩ は約 ±2.1 V で 1 倍が約 1.8 V', () => {
    const [input, out] = [amps(95, '入力'), amps(95, 'OUT')];
    [6.37, 2.12, 1.27].forEach((v, i) => expect(input[i * 2]).toBeCloseTo(v, 1));
    [5.1, 0.87, 0.33].forEach((v, i) => expect(out[i * 2]).toBeCloseTo(v, 1));
    expect(line(95, 'OUT').max).toBeCloseTo(4.85, 1);
    expect(line(95, 'OUT', { set: { p1: 22000 } }).max).toBeCloseTo(2.12, 1);
    expect(amps(95, 'OUT', { set: { p1: 22000 } })[0]).toBeCloseTo(1.77, 1);
  });
});

describe('id 96・97(ステージ 105・106): 持ち上げる・取り出す', () => {
  it('id 96: 1 倍が約 4.0 V、3 倍が約 4.5 V。戻さないと約 2.9 V と約 0.5 V', () => {
    const [on, off] = [amps(96, 'OUT'), amps(96, 'OUT', { remove: ['p1'] })];
    expect(on[0]).toBeCloseTo(4.03, 1);
    expect(on[2]).toBeCloseTo(4.45, 1);
    expect(off[0]).toBeCloseTo(2.92, 1);
    expect(off[2]).toBeCloseTo(0.51, 1);
    expect(line(96, 'OUT', { remove: ['p1'] }).max).toBeCloseTo(2.74, 1);
  });
  it('id 96: グラフの式が、小さい正弦波を入れたときの倍率と合う。つまみ 0.95 で頭が切れる', () => {
    const fig = plotOf(96);
    const base = getStage(96);
    const sine = (hz: number): StageDef => ({ ...base, fixedParts: base.fixedParts.map((p) => (p.id === 'v1' ? { ...p, params: { amplitude: 0.1, hz } } : p)) });
    [0.8, 0.5, 0].forEach((setting, i) => {
      const curve = parseExpr(fig.curves[i]!.y);
      for (const hz of [250, 500, 750, 1250]) {
        const measured = measure(sine(hz), pot('p2', setting)).max / 0.1;
        expect(Math.abs(evalExpr(curve, { ...fig.params, x: hz / 1000 }) / measured - 1)).toBeLessThan(0.02);
      }
    });
    expect(measure(base, pot('p2', 0.95)).max).toBeGreaterThan(8.99);
    expect(measure(base).max).toBeLessThan(8.1);
  });
  it('id 97: 3 倍が約 1.7 V、1 倍が約 0.5 V。4.7 kΩ は 1 倍が約 4.1 V、1 µF は 1 倍が主役', () => {
    const out = amps(97, 'OUT');
    expect(out[2]).toBeCloseTo(1.72, 1);
    expect(out[0]).toBeCloseTo(0.53, 1);
    expect(line(97, 'OUT').max).toBeCloseTo(2.44, 1);
    expect(amps(97, 'OUT', { set: { p3: 4700 } })[0]).toBeCloseTo(4.06, 1);
    const big = amps(97, 'OUT', { set: { p1: 1e-6 } });
    expect(big[0]! / big[2]!).toBeGreaterThan(10);
  });
});

describe('id 143(ステージ 113): 角を丸くする', () => {
  it('0.6 V はそのまま、2 V は 1.35 V。1 個だけだと下の山は −2 V', () => {
    const found = line(143, 'OUT', { atS: [0.0123, 0.013] }).at!;
    expect(found[0]!.value).toBeCloseTo(0.6, 2);
    expect(found[1]!.value).toBeCloseTo(1.35, 2);
    expect(line(143, 'OUT').min).toBeCloseTo(-1.35, 2);
    const one = line(143, 'OUT', { remove: ['p4'] });
    expect([one.max, one.min].map((v) => Number(v.toFixed(2)))).toEqual([1.35, -2]);
  });
  it('枝が 4.7 kΩ なら約 1.12 V、22 kΩ なら約 1.59 V。2 本とも 4.7 kΩ なら同じ形', () => {
    expect(line(143, 'OUT', { set: { p2: 4700 } }).max).toBeCloseTo(1.12, 2);
    expect(line(143, 'OUT', { set: { p2: 22000 } }).max).toBeCloseTo(1.59, 2);
    expect(line(143, 'OUT', { set: { p1: 4700, p2: 4700 } }).max).toBeCloseTo(1.35, 2);
  });
  it('3 倍の音は約 0.18 V からほぼ 0 V へ。高さを 1000 Hz にしても山は 1.35 V', () => {
    expect(amps(143, '入力')[2]).toBeCloseTo(0.18, 2);
    expect(amps(143, '入力')[4]).toBeCloseTo(0.065, 2);
    const out = amps(143, 'OUT');
    expect(out[0]).toBeCloseTo(1.23, 2);
    expect(out[2]).toBeLessThan(0.005);
    expect(out[4]).toBeCloseTo(0.045, 2);
    const stage = getStage(143);
    const fast: StageDef = { ...stage, fixedParts: stage.fixedParts.map((p) => (p.id === 'v1' ? { ...p, params: { ...p.params!, hz: 1000 } } : p)) };
    expect(measure(fast, (p) => fast.fixedParts.find((f) => f.id === p.id) ?? p).max).toBeCloseTo(1.35, 2);
  });
});
