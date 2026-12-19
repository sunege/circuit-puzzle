// ワールド 2 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import { explainOf, explainStage } from '../explain';
import type { WaveFigure } from '../types';
import { figureSim, simSeries } from '../wave';

/** 見比べの選択肢 label の、1 秒より後の OUT の最大・最小 */
function outRange(stageId: number, label: string): { max: number; min: number } {
  const figure = explainOf(stageId)?.cards.flatMap((c) => c.compare ?? []).find((c) => c.label === label)?.figure as WaveFigure;
  const stage = explainStage(stageId)!;
  const { ev, sim } = figureSim(stage, figure);
  const late = simSeries(stage, ev, sim, 'OUT').values.filter((_, i) => sim.times[i]! > 1);
  return { max: Math.max(...late), min: Math.min(...late) };
}

/** 文の「約 N V」と合うか(四捨五入の幅。0.05 V まで) */
function about(actual: number, written: number): void {
  expect(Math.abs(actual - written), `${actual} V は 約 ${written} V ではない`).toBeLessThan(0.05);
}

describe('id 124(ステージ 21)', () => {
  it('想定解: 谷 約 −0.7 V・山 約 6.6 V', () => {
    const r = outRange(124, '想定解');
    about(r.min, -0.7);
    about(r.max, 6.6);
  });
  it('ダイオードなし: 山 約 3.9 V・谷 約 −4.1 V(持ち上がらない)', () => {
    const r = outRange(124, 'ダイオードなし');
    about(r.max, 3.9);
    about(r.min, -4.1);
  });
  it('抵抗 10 kΩ: 山 約 3.4 V(電圧を保てない)', () => {
    about(outRange(124, '抵抗 10 kΩ').max, 3.4);
  });
});
