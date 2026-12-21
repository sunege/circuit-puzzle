import { describe, expect, it } from 'vitest';
import { evaluateBoard } from '../stages/evaluate';
import { getStage } from '../stages/index';
import { withStageFixtures } from '../stages/types';
import type { StageDef } from '../stages/types';
import type { BoardState } from './model';
import { sparkGaps } from './sparks';

const EMPTY: BoardState = { parts: [], wires: [] };

function gapsOn(stage: StageDef, board: BoardState) {
  const ev = evaluateBoard(stage, board);
  if (!ev.sim || !ev.pointNodes) throw new Error('評価できません');
  return sparkGaps(withStageFixtures(stage, board), ev.sim, ev.pointNodes);
}

describe('sparkGaps', () => {
  it('id 17: 何も足さないと、スイッチを切った 1 秒に接点のすき間でとぶ', () => {
    const gaps = gapsOn(getStage(17), EMPTY);
    expect(gaps.map((g) => g.partId)).toEqual(['s1']);
    expect(gaps[0].times).toHaveLength(1);
    expect(gaps[0].times[0]).toBeCloseTo(1, 3);
    // 縦に置いたスイッチ((4,10) から上へ 2 マス)の、本体の両端
    expect(gaps[0].from).toEqual({ x: 4, y: 9.5 });
    expect(gaps[0].to).toEqual({ x: 4, y: 8.5 });
  });

  it('id 17: 想定解(ダイオードあり)ではとばない', () => {
    const stage = getStage(17);
    if (!stage.reference) throw new Error('想定解がない');
    expect(gapsOn(stage, stage.reference)).toEqual([]);
  });

  it('スイッチがなければ、いちばん電圧のかかる半導体を選ぶ', () => {
    const board: BoardState = {
      parts: [
        { id: 'l', type: 'inductor', x: 0, y: 0, rot: 0, value: 1 },
        { id: 'm', type: 'nmos', x: 2, y: 4, rot: 0 },
      ],
      wires: [],
    };
    const sim = {
      times: Float64Array.of(0, 1, 2, 3),
      voltages: [Float64Array.of(0, 0, 0, 0), Float64Array.of(5, 3000, 3000, 5)],
      currents: {},
      short: null,
      spark: { t: 1, volts: 3000 },
      warnings: [],
    };
    // コイルの左端・ソース・ゲートは GND、コイルの右端とドレインが 3000 V
    const gaps = sparkGaps(board, sim, { '0,0': 0, '2,0': 1, '2,4': 0, '4,3': 1, '4,5': 0 });
    expect(gaps.map((g) => [g.partId, g.times])).toEqual([['m', [1]]]); // 超え続けている間は 1 回
  });
});
