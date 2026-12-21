// 測定した盤の、時刻で出る印(焼けた・熱い部品と火花)をまとめて持つ。
import type { BoardState } from '../../board/model';
import { sparkGaps } from '../../board/sparks';
import type { Evaluation } from '../../stages/evaluate';
import { withStageFixtures } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { createBurnMarks } from './burnMarks';
import { createSparkLayer } from './sparkLayer';

export interface EventMarks {
  /** 測定のたびに呼ぶ(印は setTime で付く)。 */
  set(board: BoardState, ev: Evaluation): void;
  /** 盤の時刻を渡す。quiet なら火花を出さずに時刻だけ合わせる。 */
  setTime(t: number, quiet?: boolean): void;
  reattach(): void;
  clear(): void;
}

export function createEventMarks(stage: StageDef, svg: SVGSVGElement): EventMarks {
  const burns = createBurnMarks(svg);
  const sparks = createSparkLayer(svg);
  return {
    set(board, ev) {
      burns.set(ev.burned, ev.hot);
      // 盤の警告と同じく、ショートのときは火花を出さない(boardWarningText)
      const { sim, pointNodes } = ev;
      sparks.set(sim && pointNodes && ev.judge?.short !== true ? sparkGaps(withStageFixtures(stage, board), sim, pointNodes) : []);
    },
    setTime(t, quiet) {
      burns.setTime(t);
      sparks.setTime(t, quiet);
    },
    reattach() {
      burns.reattach();
      sparks.reattach();
    },
    clear() {
      burns.clear();
      sparks.clear();
    },
  };
}
