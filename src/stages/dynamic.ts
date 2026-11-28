// 動的な面(T91): 実験室の設定から作った面など、実行時に登録する面。純粋なモジュール(DOM に触れない)。
import type { StageDef } from './types';

const dynamic = new Map<number, StageDef>();

/** 面を登録する(同じ id は置き換える)。`getStage(id)` が返すようになる。 */
export function setDynamicStage(stage: StageDef): void {
  dynamic.set(stage.id, stage);
}

export function clearDynamicStage(id: number): void {
  dynamic.delete(id);
}

export function getDynamicStage(id: number): StageDef | undefined {
  return dynamic.get(id);
}
