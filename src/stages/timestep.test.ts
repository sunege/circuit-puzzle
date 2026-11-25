import { describe, expect, it } from 'vitest';
import stage06 from './data/stage06.json';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { getTarget } from './target';
import type { StageDef } from './types';
import { validateStage } from './validate';

/** 目標波形(200 点)を線形補間して時刻 t の値を読む */
function targetAt(stage: StageDef, t: number): number {
  const s = getTarget(stage).samples[0];
  const pos = (t / stage.durationS) * (s.length - 1);
  const i = Math.min(Math.floor(pos), s.length - 2);
  return s[i] + (s[i + 1] - s[i]) * (pos - i);
}

describe('面ごとの時間刻み dtS', () => {
  it('1e-3・5e-4・2e-4・1e-4 は通り、それ以外はエラー', () => {
    for (const dtS of [1e-3, 5e-4, 2e-4, 1e-4]) expect(validateStage({ ...stage06, dtS }).dtS).toBe(dtS);
    expect(validateStage(stage06).dtS).toBeUndefined();
    for (const dtS of [3e-4, 1e-5, 0, -1e-3, '1e-4']) expect(() => validateStage({ ...stage06, dtS })).toThrow(/dtS/);
  });

  it('面 6 を 1e-4 にした複製: 想定解の 1.5 s の値が式の値に近づき、判定もそのまま動く', () => {
    const coarse = getStage(6);
    const fine = validateStage({ ...stage06, dtS: 1e-4 });
    const exact = 5 * (1 - Math.exp(-1));
    const errCoarse = Math.abs(targetAt(coarse, 1.5) - exact);
    const errFine = Math.abs(targetAt(fine, 1.5) - exact);
    expect(errFine).toBeLessThan(errCoarse);

    // 200 点に間引いた目標と、細かい刻みのシミュレーション結果で判定できる
    expect(getTarget(fine).samples[0]).toHaveLength(200);
    const ev = evaluateBoard(fine, fine.reference);
    expect(ev.issues).toEqual([]);
    expect(ev.sim?.times).toHaveLength(Math.round(fine.durationS / 1e-4) + 1);
    expect(ev.judge?.passed).toBe(true);
  });
});
