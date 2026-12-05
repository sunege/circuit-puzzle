// 故障の面(T104)の盤の操作: 交換できる固定部品を選び、ツールバーの「🔧 新品に交換」で `repaired` に足す(交換済みなら「元の部品に戻す」。T245)。
import type { PlacedPart } from '../../board/model';
import { isFaultStage, isRepairable, isRepaired, repairPart, repairableIds, repairsLeft, unrepairPart } from '../../stages/fault';
import { movableFixedPartIds } from '../../stages/fixtures';
import type { StageDef } from '../../stages/types';
import { replaceBoard } from '../state';
import type { InteractionCtx } from './context';
import type { SelectionToolbarHandlers } from './selectionToolbar';

/** 故障の面で、選べる(交換できる)固定部品か。 */
export function selectableForRepair(ctx: InteractionCtx, part: PlacedPart): boolean {
  return isFaultStage(ctx.opts.stage) && isRepairable(part);
}

/** 押して当たる固定部品(`pickTarget` の movable)。ふつうは動かせる電源(T88)、故障の面は交換できる部品(テスターのピン・選択)。 */
export function pickableFixedIds(stage: StageDef): ReadonlySet<string> {
  return isFaultStage(stage) ? repairableIds(stage) : movableFixedPartIds(stage);
}

/** ツールバーの「新品に交換」の中身。故障の面でなければ空(ボタンを出さない)。 */
export function repairHandlers(ctx: InteractionCtx): Pick<SelectionToolbarHandlers, 'repair' | 'isRepaired' | 'repairsLeft'> {
  if (!isFaultStage(ctx.opts.stage)) return {};
  return {
    // 交換・元に戻すは履歴に積まず置き換える(履歴で戻すと回数まで戻ってしまうため。T245)
    repair: () => {
      const id = ctx.selected;
      if (!id) return;
      const board = ctx.present();
      replaceBoard(ctx.opts.store, isRepaired(board, id) ? unrepairPart(board, id) : repairPart(ctx.opts.stage, board, id));
    },
    isRepaired: (id) => isRepaired(ctx.present(), id),
    repairsLeft: () => repairsLeft(ctx.opts.stage, ctx.present()),
  };
}
