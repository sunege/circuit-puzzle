// 自作の問題を遊ぶ(T110): 一覧のカードと URL・ファイルから開くときの入口。
import { customEntriesOf } from '../game/customStages';
import { customStageId } from '../stages/custom';
import { setDynamicStage } from '../stages/dynamic';
import { gotoStage } from './state';
import type { AppStore } from './state';

/** key の問題を遊ぶ(今のセーブでの並びの番号で id をふる)。なければ false。盤面は保存しないので、遊ぶたびに空から。 */
export function playCustomStage(store: AppStore, key: string): boolean {
  const list = customEntriesOf(store.getState().save);
  const index = list.findIndex((e) => e.key === key);
  if (index < 0) return false;
  setDynamicStage({ ...list[index].stage, id: customStageId(index) });
  gotoStage(store, customStageId(index));
  return true;
}
