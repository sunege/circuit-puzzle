// ホームの作業机(T186、純粋)。机に並べる飾りと、数の文を決める。
import { GOODS, KIT_PEN_ID, KIT_SYNTH_ID, KIT_TRACER_ID } from '../game/economy';
import type { GoodDef } from '../game/economy';
import { ownsGood } from '../game/goods';
import { KIT_GROUP_ID, KIT_PEN_GROUP_ID, KIT_TRACER_GROUP_ID } from '../game/labExamples';
import { isCleared } from '../game/progress';
import type { SaveData } from '../game/progress';
import { allStages } from '../stages';
import { groupByWorld } from '../stages/worlds';
import type { DeskProgress } from './deskPlay';
import { worldStars } from './worldNav';

/** 飾りの品物(GOODS の順)。 */
export const DESK_GOODS: readonly GoodDef[] = GOODS.filter((g) => g.kind === 'desk');

export interface DeskView {
  /** 机に並べる飾り(買った順でなく GOODS の順。全開放では全部)。 */
  items: GoodDef[];
  /** 「飾り 3 / 8」。 */
  countText: string;
}

export function deskItems(save: SaveData): DeskView {
  const items = DESK_GOODS.filter((g) => ownsGood(save, g.id));
  return { items, countText: `飾り ${items.length} / ${DESK_GOODS.length}` };
}

/** 机に出すキット(回路を含むオマケ)。飾りではなく、押すと回路例のそのキットの欄へ飛ぶ入口。 */
export interface DeskKit {
  /** 絵とボタンの名前(`data-desk`・`data-action`)。 */
  id: string;
  goodId: string;
  /** 回路例の欄の id。 */
  groupId: number;
  label: string;
}

/** 机に並べる順。回路を含むキットを足すときは、ここと回路例の欄の両方に加える。 */
export const DESK_KITS: readonly DeskKit[] = [
  { id: 'desk-synth', goodId: KIT_SYNTH_ID, groupId: KIT_GROUP_ID, label: 'シンセサイザーの回路例を開く' },
  { id: 'desk-tracer', goodId: KIT_TRACER_ID, groupId: KIT_TRACER_GROUP_ID, label: 'カーブトレーサーの回路例を開く' },
  { id: 'desk-pen', goodId: KIT_PEN_ID, groupId: KIT_PEN_GROUP_ID, label: 'お絵かきペンの回路例を開く' },
];

/** 机に出すキット(買っているか、全開放)。 */
export function deskKits(save: SaveData): DeskKit[] {
  return DESK_KITS.filter((k) => ownsGood(save, k.goodId));
}

/** ホームの一覧に並ぶ面(ワールドに入った面)のうち、クリアした数と全部の数・星の合計。一覧の上の数と同じ数え方(T301・T302)。 */
export function clearedProgress(save: SaveData): DeskProgress {
  const groups = groupByWorld(allStages());
  const ids = groups.flatMap((g) => g.stages.map((s) => s.id));
  const stars = groups.reduce((n, g) => n + worldStars(save, g.stages).got, 0);
  return { cleared: ids.filter((id) => isCleared(save, id)).length, total: ids.length, stars };
}
