import { describe, expect, it } from 'vitest';
import baseline from './targetBaseline.json';
import { allStages } from './index';
import { getTarget } from './target';

/**
 * T42 で時間刻みとダイオードの反復を作り直す前に記録した、全面の目標波形(200 点)。
 * シミュレータの土台を変えても、今の 10 面の結果が変わらないことを確かめる(記録のない面 11 以降は対象外)。
 */
const recorded = baseline as Record<string, number[][]>;

describe('目標波形が T42 の前と同じ', () => {
  for (const stage of allStages().filter((s) => String(s.id) in recorded)) {
    it(`面 ${stage.id}`, () => {
      const want = recorded[String(stage.id)];
      const got = getTarget(stage).samples;
      expect(got.length).toBe(want.length);
      for (let p = 0; p < want.length; p++) {
        expect(got[p].length).toBe(want[p].length);
        for (let i = 0; i < want[p].length; i++) expect(Math.abs(got[p][i] - want[p][i])).toBeLessThanOrEqual(stage.id === 4 ? 1e-8 : 1e-12); // 面 4 は想定解を 3 kΩ → 2 kΩ + 1 kΩ に直した(T259)ので丸めの差が出る
      }
    });
  }
});
