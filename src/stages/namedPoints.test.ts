import { describe, expect, it } from 'vitest';
import { allStages } from './index';
import { namedPointLabels } from './types';

describe('グラフに出ない点の名前', () => {
  it('ワールド 15 の REF・SW などだけが名前の点で、目標の文で説明している', () => {
    const found = allStages().flatMap((s) => {
      const labels = [...namedPointLabels(s)];
      for (const l of labels) expect(s.goal, `面 id ${s.id}`).toContain(`${l} は`);
      return labels.length > 0 ? [[s.id, labels]] : [];
    });
    expect(found).toEqual([
      [113, ['REF']],
      [115, ['SW']],
      [116, ['SW']],
      [117, ['VIN']],
      [118, ['SW']],
      [119, ['A']],
      [120, ['REF', 'VSET']],
      [121, ['VSET']],
      [126, ['X']],
      [130, ['P']],
      [133, ['D1', 'G1', 'Q1', 'D2', 'G2', 'Q̄2']],
      [135, ['A', 'B']],
      [137, ['X']],
      [138, ['X']],
      [140, ['E', 'B']],
      [141, ['A', 'P', 'M']],
      [142, ['P', 'M']],
    ]);
  });
});
