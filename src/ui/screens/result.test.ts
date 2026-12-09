import { describe, expect, it } from 'vitest';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import { withFixedParts } from '../../board/model';
import { clearStarLabel, finaleText, judgePrecision, precisionStarLabel, judgeTolerance, remainingStarsText, starItems, resultBarText, resultMetrics } from './result';

describe('resultMetrics(T59)', () => {
  const lines = (id: number): string[] => {
    const stage = getStage(id);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference));
    if (!ev.judge) throw new Error('judge');
    return resultMetrics(stage, ev.judge);
  };
  it('面 30 は測定点ごとに周波数と振れ幅の 1 行', () => {
    const l = lines(30);
    expect(l).toHaveLength(2);
    expect(l[0]).toMatch(/^OUT1 周波数 [\d.]+ Hz\(目標 [\d.]+\)・振れ幅 [\d.]+ V\(目標 [\d.]+\)$/);
    expect(l[1]).toMatch(/^OUT2 周波数/);
  });
  it('面 4 は測定点ごとの誤差、1 つの面は今のまま', () => {
    expect(lines(4).map((x) => x.slice(0, 8))).toEqual(['OUT1 誤差 ', 'OUT2 誤差 ']);
    expect(lines(2)).toHaveLength(1);
    expect(lines(2)[0]).toMatch(/^誤差 /);
  });
});

describe('remainingStarsText', () => {
  const stars = (clear: boolean, precision: boolean, cost: boolean) => ({ clear, precision, cost });

  it('星が 2 つなら、取っていない星の名前を出す', () => {
    expect(remainingStarsText(true, stars(true, true, false))).toBe('あと: コスト');
    expect(remainingStarsText(true, stars(true, false, true))).toBe('あと: 精度');
  });

  it('取っていない星が複数なら「・」でつなぐ', () => {
    expect(remainingStarsText(true, stars(true, false, false))).toBe('あと: 精度・コスト');
  });

  it('3 つそろっている・未クリア・記録なしは出さない', () => {
    expect(remainingStarsText(true, stars(true, true, true))).toBeNull();
    expect(remainingStarsText(false, stars(false, false, false))).toBeNull();
    expect(remainingStarsText(true, undefined)).toBeNull();
  });
});

describe('resultBarText', () => {
  it('星の印と増えたコインを 1 行にする', () => {
    expect(resultBarText({ clear: true, precision: true, cost: false }, 35)).toBe('クリア! ★★☆ +35 コイン');
  });
  it('コインが増えなければコインは書かない', () => {
    expect(resultBarText({ clear: true, precision: false, cost: false }, 0)).toBe('クリア! ★☆☆');
  });
});

describe('finaleText(T55、T79)', () => {
  it('このクリアで全面がそろった回だけ、全面クリアの一言', () => {
    expect(finaleText(true, 29, 30, 30)).toBe('全 30 ステージをクリア! おめでとうございます');
    expect(finaleText(false, 29, 30, 30)).toBe('全 30 ステージをクリア! おめでとうございます');
  });
  it('すでに全面クリア済みなら出さない', () => {
    expect(finaleText(true, 30, 30, 30)).toBeNull();
    expect(finaleText(false, 30, 30, 30)).toBeNull();
  });
  it('最後の面で残りがあれば、残りの面の数', () => {
    expect(finaleText(true, 27, 28, 30)).toBe('最後のステージをクリア! まだクリアしていないステージが 2 個あります');
  });
  it('最後でない面で残りがあれば出さない', () => {
    expect(finaleText(false, 11, 12, 30)).toBeNull();
  });
});

describe('clearStarLabel(T224)', () => {
  it('許容幅から星の文言を作る', () => {
    expect(clearStarLabel()).toBe('誤差 5% 以内');
    expect(clearStarLabel(0.25)).toBe('誤差 25% 以内');
    expect(clearStarLabel(0.08)).toBe('誤差 8% 以内');
    expect(judgeTolerance(getStage(91).judge)).toBe(0.25);
    expect(judgeTolerance(getStage(87).judge)).toBe(0.08);
    expect(starItems({ clear: true, precision: false, cost: false }, undefined, false, 0.25)[0].label).toBe('誤差 25% 以内');
  });
});

describe('precisionStarLabel(T225)', () => {
  it('精度の上限から星の文言を作る', () => {
    expect(precisionStarLabel()).toBe('精度 1% 以内');
    expect(precisionStarLabel(0.08)).toBe('精度 8% 以内');
    expect(judgePrecision(getStage(89).judge)).toBe(0.08);
    expect(judgePrecision(getStage(87).judge)).toBeUndefined();
    expect(starItems({ clear: true, precision: true, cost: false }, undefined, false, 0.25, 0.08)[1].label).toBe('精度 8% 以内');
  });
});
