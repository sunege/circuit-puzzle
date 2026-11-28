// 故障の面(T104)の盤の操作: 交換できる固定部品を選び、ツールバーの「🔧 新品に交換」で `repaired` に足す。
import type { PlacedPart } from '../../board/model';
import { isFaultStage, isRepairable, isRepaired, repairPart, repairableIds } from '../../stages/fault';
import { movableFixedPartIds } from '../../stages/fixtures';
import type { StageDef } from '../../stages/types';
import { pushBoard } from '../state';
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
export function repairHandlers(ctx: InteractionCtx): Pick<SelectionToolbarHandlers, 'repair' | 'isRepaired'> {
  if (!isFaultStage(ctx.opts.stage)) return {};
  return {
    // 交換は履歴に 1 件(元に戻すで戻る)。交換済みなら同じ盤面なので何も積まない
    repair: () => {
      if (ctx.selected) pushBoard(ctx.opts.store, repairPart(ctx.present(), ctx.selected));
    },
    isRepaired: (id) => isRepaired(ctx.present(), id),
  };
}
