// 面の一覧のワールドの目次(T235)の中身。DOM に触れない純粋な部分(共通の部分は sectionNav.ts)。
import { canPlay } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { displayNo } from '../stages/worlds';
import { sumItems } from './sectionNav';
import type { SectionNavItem } from './sectionNav';
import type { WorldDef } from '../stages/worlds';

const STAR_KEYS = ['clear', 'precision', 'cost'] as const;

/** そのワールドで取った星の数と、取れる星の数(面の数 × 3)。 */
export function worldStars(save: SaveData, stages: readonly StageDef[]): { got: number; total: number } {
  let got = 0;
  for (const stage of stages) {
    const stars = save.stages[stage.id]?.stars;
    got += STAR_KEYS.filter((k) => stars?.[k]).length;
  }
  return { got, total: stages.length * STAR_KEYS.length };
}

/** ワールドの見出しの星の文「★ 12 / 15」。 */
export function worldStarsText(stars: { got: number; total: number }): string {
  return `★ ${stars.got} / ${stars.total}`;
}

export type WorldNavItem = SectionNavItem;

/** 目次の項目(`groups` は `groupByWorld(allStages())` の結果)。 */
export function worldNavItems(save: SaveData, groups: readonly { world: WorldDef; stages: readonly StageDef[] }[]): WorldNavItem[] {
  return groups.map(({ world, stages }) => {
    const { got, total } = worldStars(save, stages);
    const first = world.stages[0];
    const last = world.stages[world.stages.length - 1];
    return {
      id: world.id,
      title: world.title,
      sub: `ステージ ${displayNo(first)}〜${displayNo(last)}`,
      got,
      total,
      complete: got === total,
      locked: !canPlay(save, first),
    };
  });
}

/** 全ワールドの星の合計。 */
export const totalStars = sumItems;
