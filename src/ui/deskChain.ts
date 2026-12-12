// 8 つそろったときの連鎖の順と間隔(T302、純粋)。GOODS の順に CHAIN_STEP_MS ずつずらし、最後(トロフィー)の紙吹雪で終わる。
import { GOODS } from '../game/economy';

export const CHAIN_STEP_MS = 350;
/** 最後のトロフィーの番が始まってから終わるまで(画面全体の紙吹雪の長さ)。 */
export const CHAIN_FINALE_MS = 1_500;
export const CHAIN_ORDER: readonly string[] = GOODS.filter((g) => g.kind === 'desk').map((g) => g.id);
/** 連鎖の始まりから終わりまで。 */
export const CHAIN_MS = (CHAIN_ORDER.length - 1) * CHAIN_STEP_MS + CHAIN_FINALE_MS;

export interface ChainStep {
  id: string;
  /** その飾りの番が来る時刻(ms)。 */
  at: number;
}

export function chainSteps(startedAt: number): ChainStep[] {
  return CHAIN_ORDER.map((id, i) => ({ id, at: startedAt + i * CHAIN_STEP_MS }));
}
