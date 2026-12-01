// 回路の図の盤(T146)。tweakBoard も同じ外し方・値の入れ方を使う。
import { withFixedParts } from '../board/fixed';
import { EMPTY_BOARD } from '../board/model';
import type { BoardState } from '../board/model';
import { withStageFixtures } from '../stages/types';
import type { StageDef } from '../stages/types';
import type { CircuitFigure } from './types';

/** 部品を外し(配線は残す)、値を入れる。 */
export function editParts(board: BoardState, remove: readonly string[] = [], set: Readonly<Record<string, number>> = {}): BoardState {
  return {
    ...board,
    parts: board.parts
      .filter((p) => !remove.includes(p.id))
      .map((p) => (set[p.id] !== undefined ? { ...p, value: set[p.id] } : p)),
  };
}

/** 図の盤(`show` の盤から `remove` を外し、`set` を入れたもの)。 */
export function figureBoard(stage: StageDef, fig: CircuitFigure): BoardState {
  const base = fig.show === 'fixed' ? withStageFixtures(stage, EMPTY_BOARD) : withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
  return editParts(base, fig.remove, fig.set);
}
