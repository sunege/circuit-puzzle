// 第 12 章「電源アダプタ」(T319): データ・単元の面(710〜717)・波形の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, chaptersForWorld, getLesson, lessonNo } from './chapters';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { tweakWaveData, waveArea, waveFigureData, waveSlope } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c12-rms', 'c12-xformer', 'c12-mutual', 'c12-dot', 'c12-bridge', 'c12-ripple', 'c12-zener', 'c12-series'];

/** 単元の面 stage の図(extra は fromS・remove・set) */
const dataOf = (stage: number, probes: string[], extra: Partial<WaveFigure> = {}): WaveData =>
  waveFigureData(getLessonStage(stage), { kind: 'wave', stage, show: 'reference', probes, ...extra });
/** 単元 id の「動かす」カードの、選択肢の波形(線の名前は選択肢の label) */
function tweakOf(id: string): WaveData {
  const card = getLesson(id).cards.find((c): c is TweakCard => c.kind === 'tweak')!;
  return tweakWaveData(getLessonStage(card.stage), card);
}
const lineOf = (d: WaveData, label: string): Float64Array => {
  const l = d.lines.find((x) => x.label === label);
  if (!l) throw new Error(`no line ${label}`);
  return l.values;
};
const valueAt = (d: WaveData, label: string, t: number): number => {
  const i = Math.round(((t - d.startS) / (d.durationS - d.startS)) * (d.times.length - 1));
  return lineOf(d, label)[i]!;
};
const maxOf = (d: WaveData, label: string): number => Math.max(...Array.from(lineOf(d, label)));
const minOf = (d: WaveData, label: string): number => Math.min(...Array.from(lineOf(d, label)));
const rippleOf = (d: WaveData, label: string): number => maxOf(d, label) - minOf(d, label);
/** 相対誤差 rel の内側 */
const near = (actual: number, expected: number, rel: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * rel);
};
/** どの点も lo〜hi の内側(両側に tol の余裕) */
const within = (d: WaveData, label: string, lo: number, hi: number, tol: number): void => {
  expect(minOf(d, label), `${label} の最小`).toBeGreaterThanOrEqual(lo - tol);
  expect(maxOf(d, label), `${label} の最大`).toBeLessThanOrEqual(hi + tol);
};

describe('第 12 章のデータ', () => {
  it('応用編の章で、単元とカードの数', () => {
    const c12 = allChapters()[11]!;
    expect(c12.applied).toBe(true);
    expect(c12.worlds).toEqual([9]);
    expect(c12.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(c12.lessons.map((l) => l.cards.length)).toEqual([8, 9, 8, 6, 7, 10, 8, 9]);
    expect(lessonNo('c12-series')).toBe('12-8');
    expect(chaptersForWorld(9)).toEqual([c12]);
  });
  it('面との対応と前提の単元', () => {
    expect(LESSONS.map((id) => getLesson(id).stages)).toEqual([[72], [72, 74], [73], [74], [75], [76], [77], [78, 79]]);
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c11-integ'],
      ['c11-rules', 'c12-rms'],
      ['c11-exp', 'c12-xformer'],
      ['c12-xformer'],
      ['c12-rms'],
      ['c11-integ', 'c11-exp'],
      ['c12-ripple'],
      ['c12-zener'],
    ]);
  });
});

describe('第 12 章の単元の面', () => {
  it('710〜717 の想定解が issues なしで解ける', () => {
    for (let id = 710; id <= 717; id++) {
      const stage = getLessonStage(id);
      const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.sim, `${id}`).toBeTruthy();
      // 711 の負荷 10 Ω は定格 1 W を超える(約 6.9 W)。章の図と「動かす」は波形だけなので画面には出ない
      if (id !== 711) expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
      expect(ev.judge?.passed, `${id}`).toBe(true);
    }
  });
});

describe('第 12 章の図の数値', () => {
  it('710: 2 乗の平均と、半周期の平均', () => {
    near(waveArea(dataOf(710, ['2 乗']), '2 乗', 1 / 60, 2 / 60) * 60, 1.25, 0.02);
    near(waveArea(dataOf(710, ['入力']), '入力', 1 / 60, 1.5 / 60) * 120, 3.18, 0.02);
  });
  it('711: 負荷 10 Ω の電圧と電流', () => {
    const d = dataOf(711, ['OUT', '一次の電流', '二次の電流'], { fromS: 0.45 });
    near(maxOf(d, 'OUT'), 11.76, 0.02);
    near(maxOf(d, '二次の電流'), 1.176, 0.02);
    near(maxOf(d, '一次の電流'), 0.123, 0.02);
  });
  it('711: 負荷を外す・巻数比を変える', () => {
    const open = dataOf(711, ['OUT', '一次の電流'], { fromS: 0.45, remove: ['p1'] });
    near(maxOf(open, 'OUT'), 14.1, 0.03);
    near(maxOf(open, '一次の電流'), 37.5e-3, 0.03);
    const ratio = tweakOf('c12-xformer');
    near(maxOf(ratio, '5'), 15.7, 0.03);
    near(maxOf(ratio, '20'), 6.7, 0.03);
  });
  it('712: 方形波のあとの減り方と、一次の電流の傾き', () => {
    const d = dataOf(712, ['OUT', '一次の電流']);
    near(valueAt(d, 'OUT', 0.05), 5.45, 0.02);
    near(valueAt(d, 'OUT', 0.1), 3.3, 0.02);
    near(waveSlope(d, '一次の電流', 0.05), 0.556, 0.03);
    near(waveSlope(d, '一次の電流', 0.1), 0.337, 0.03);
    expect(valueAt(d, 'OUT', 0.25)).toBeLessThan(-8);
    near(valueAt(dataOf(712, ['OUT'], { set: { p1: 10 } }), 'OUT', 0.05), 0.545, 0.02);
  });
  it('713: 2 つの巻線の向き', () => {
    const d = dataOf(713, ['OUT1', 'OUT2']);
    expect(maxOf(d, 'OUT1')).toBeGreaterThan(13.8);
    expect(maxOf(d, 'OUT1')).toBeLessThan(14.2);
    expect(maxOf(d, 'OUT2')).toBeGreaterThan(6.8);
    expect(maxOf(d, 'OUT2')).toBeLessThan(7.3);
    expect(valueAt(d, 'OUT1', 1 / 240)).toBeGreaterThan(0);
    expect(valueAt(d, 'OUT2', 1 / 240)).toBeLessThan(0);
  });
  it('714: ブリッジの山と平均', () => {
    const d = dataOf(714, ['OUT']);
    near(maxOf(d, 'OUT'), 12.7, 0.02);
    near(waveArea(d, 'OUT', 1 / 60, 1.5 / 60) * 120, 7.19, 0.03);
  });
  it('715: リップルとコンデンサの電流', () => {
    const d = dataOf(715, ['OUT', 'C の電流'], { fromS: 0.5 });
    within(d, 'OUT', 11.33, 11.4, 0.02);
    const caps = tweakOf('c12-ripple');
    expect(rippleOf(caps, '100 µF')).toBeGreaterThan(5 * rippleOf(caps, '1000 µF'));
    within(dataOf(715, ['OUT'], { fromS: 0.5, set: { r1: 100 } }), 'OUT', 7.7, 8.04, 0.05);
    near(maxOf(d, 'C の電流'), 49e-3, 0.05);
    near(minOf(d, 'C の電流'), -11.4e-3, 0.03);
    near(maxOf(dataOf(715, ['C の電流']), 'C の電流'), 0.5, 0.03);
  });
  it('12-6 の拡大図: 描く範囲 toS・縦軸 yFrom〜yTo に線と印が収まり、見積もりの式の数値が通る', () => {
    const figs = getLesson('c12-ripple').cards.flatMap((c) => (c.kind === 'text' && c.figure?.kind === 'wave' && c.figure.toS !== undefined ? [c.figure] : []));
    expect(figs.length).toBe(3);
    for (const f of figs) {
      const d = waveFigureData(getLessonStage(f.stage), f);
      expect(d.endS).toBeCloseTo(0.5333, 6);
      expect(d.times[d.times.length - 1]).toBeCloseTo(0.5333, 6);
      if (f.yFrom === undefined || f.yTo === undefined) continue;
      expect([f.yFrom, f.yTo]).toEqual([11.32, 11.41]);
      expect(minOf(d, 'OUT')).toBeGreaterThan(f.yFrom);
      expect(maxOf(d, 'OUT')).toBeLessThan(f.yTo);
      for (const m of f.marks ?? []) if (m.v !== undefined) expect(m.v > f.yFrom && m.v < f.yTo).toBe(true);
    }
    // 放電の塗り: 電流 −11.4 mA × 約 6 ms ≒ 放電した電荷(−68 µC)。見積もりの半周期(8.3 ms)なら −95 µC → ÷ 1000 µF = 0.095 V
    const cur = dataOf(715, ['C の電流'], { fromS: 0.5, toS: 0.5333 });
    near(waveArea(cur, 'C の電流', 0.5053, 0.5113), -11.4e-3 * 0.006, 0.05);
    near((11.4e-3 * (1 / 120)) / 1e-3, 0.095, 0.01);
  });
  it('716: ツェナーの定電圧', () => {
    const d = dataOf(716, ['OUT', 'ツェナーの電流'], { fromS: 0.1 });
    within(d, 'OUT', 5.11, 5.11, 0.02);
    near(minOf(d, 'ツェナーの電流'), 5.3e-3, 0.05);
    near(maxOf(d, 'ツェナーの電流'), 7.9e-3, 0.05);
    // 立ち上がり(コンデンサが充電中。0.1 秒ごろの 1 周期は 5.3〜6.1 mA)と、落ち着いたあとのリップルの揺れ(0.3 秒ごろの 1 周期)は別
    const early = dataOf(716, ['OUT', 'ツェナーの電流'], { fromS: 0.1, toS: 0.1167 });
    near(minOf(early, 'ツェナーの電流'), 5.3e-3, 0.05);
    const late = dataOf(716, ['OUT', 'ツェナーの電流'], { fromS: 0.2833 });
    near(minOf(late, 'ツェナーの電流'), 7.7e-3, 0.03);
    near(maxOf(late, 'ツェナーの電流'), 7.9e-3, 0.03);
    expect(rippleOf(late, 'ツェナーの電流')).toBeLessThan(0.3e-3);
    expect(rippleOf(late, 'OUT')).toBeLessThan(1e-3);
    const heavy = dataOf(716, ['OUT', 'ツェナーの電流'], { fromS: 0.1, set: { r1: 100 } });
    expect(maxOf(heavy, 'OUT')).toBeLessThan(1.905); // 「1.9 V 以下」は小数 2 桁の丸め(実測 1.902 V)
    expect(maxOf(heavy, 'ツェナーの電流')).toBeCloseTo(0, 5);
    // 落ち着いたあと(0.25 秒から)は OUT が 1.88〜1.90 V(「約 1.9 V」)で、ツェナーの電流は 0 のまま。11.2 V ÷ (470 + 100) × 100 = 1.96 V より少し低い
    const heavyLate = dataOf(716, ['OUT', 'ツェナーの電流'], { fromS: 0.25, set: { r1: 100 } });
    within(heavyLate, 'OUT', 1.88, 1.9, 0.01);
    expect(maxOf(heavyLate, 'ツェナーの電流')).toBeCloseTo(0, 5);
    expect(minOf(tweakOf('c12-zener'), '220 Ω')).toBeGreaterThanOrEqual(15e-3);
    // 「重い負荷には」: R = 100 Ω・負荷 1 kΩ のツェナーの電流は 36〜39 mA(R の約 43 mA = ツェナー + 負荷 5.2 mA)。電力 5.1 V × 38 mA ≈ 0.19 W は 470 Ω のとき(40 mW)の約 5 倍
    const lowR = dataOf(716, ['OUT', 'ツェナーの電流'], { fromS: 0.25, set: { p1: 100 } });
    within(lowR, 'ツェナーの電流', 36e-3, 39e-3, 1e-3);
    near(maxOf(lowR, 'OUT') / 1e3 + maxOf(lowR, 'ツェナーの電流'), 43e-3, 0.03);
    // R = 100 Ω でも 100 Ω の負荷には足りない(OUT 4.6〜4.7 V)ので、「100 Ω より小さく」
    expect(maxOf(dataOf(716, ['OUT'], { fromS: 0.25, set: { p1: 100, r1: 100 } }), 'OUT')).toBeLessThan(4.8);
    // 「抵抗の選び方」の表: 0.3 秒ごろの 1 周期(R = 220 Ω・470 Ω・1 kΩ)
    const tableRows: [number, number, number, number][] = [
      [220, 18.8e-3, 19.4e-3, 5.14],
      [470, 7.7e-3, 7.9e-3, 5.12],
      [1000, 1.4e-3, 1.5e-3, 5.1],
    ];
    for (const [r, lo, hi, out] of tableRows) {
      const row = dataOf(716, ['OUT', 'ツェナーの電流'], { fromS: 0.2833, set: { p1: r } });
      near(minOf(row, 'ツェナーの電流'), lo, 0.04); // 表は小数 1 桁の丸め(1.467 → 1.5)
      near(maxOf(row, 'ツェナーの電流'), hi, 0.04);
      near(maxOf(row, 'OUT'), out, 0.002);
    }
  });
  it('717: 重くなっても同じ電圧', () => {
    within(dataOf(717, ['OUT'], { fromS: 0.05 }), 'OUT', 4.4, 4.41, 0.01);
    near(waveArea(dataOf(717, ['入力'], { fromS: 0.05 }), '入力', 0.2, 0.3) / 0.1, 9.29, 0.02);
    const late = dataOf(717, ['入力'], { fromS: 0.25 }); // 12-8 の「リップルの最下点 9.0 V」
    near(minOf(late, '入力'), 8.99, 0.01);
    near(maxOf(late, '入力'), 9.33, 0.01);
  });
});
