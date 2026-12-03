import type { BoardState } from '../board/model';
import { boardCost } from '../stages/cost';
import { getTarget } from '../stages/target';
import type { StageDef } from '../stages/types';
import { h } from './dom';

/** 「いまのコスト 25 / 想定解 15 コイン」の文。想定解以下なら ok。 */
export function costText(cost: number, reference: number): { text: string; ok: boolean } {
  return { text: `いまのコスト ${cost} / 想定解 ${reference} コイン`, ok: cost <= reference };
}

/** コストの目安・所持コインを出す面か。実験室・ブラックボックス(T72・T106)・単元の面(T179。コインを使わない)は出さない。 */
export const showsCost = (stage: StageDef): boolean => !stage.lab && !stage.blackBox && stage.lesson !== true;

export interface CostLine {
  el: HTMLElement;
  update(board: BoardState): void;
}

/** トレイの上の端に出すコストの目安(1 行。トレイと操作パネルのどちらのときも出す)。 */
export function createCostLine(stage: StageDef): CostLine {
  const reference = getTarget(stage).referenceCost;
  const el = h('div', { class: 'tray-cost', 'aria-live': 'polite' });
  let last = '';
  return {
    el,
    update(board) {
      const { text, ok } = costText(boardCost(board), reference);
      if (text === last) return;
      last = text;
      el.textContent = text;
      el.classList.toggle('ok', ok);
    },
  };
}
