// 面の一覧のワールドの目次(T235)の中身。DOM に触れない純粋な部分。
import { canPlay } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { displayNo } from '../stages/worlds';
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

export interface WorldNavItem {
  id: number;
  title: string;
  /** 表示の番号の範囲「面 1〜8」。 */
  range: string;
  got: number;
  total: number;
  /** 星を全部取った。 */
  complete: boolean;
  /** ワールドの最初の面がまだ遊べない。 */
  locked: boolean;
}

/** 目次の項目(`groups` は `groupByWorld(allStages())` の結果)。 */
export function worldNavItems(save: SaveData, groups: readonly { world: WorldDef; stages: readonly StageDef[] }[]): WorldNavItem[] {
  return groups.map(({ world, stages }) => {
    const { got, total } = worldStars(save, stages);
    const first = world.stages[0];
    const last = world.stages[world.stages.length - 1];
    return {
      id: world.id,
      title: world.title,
      range: `面 ${displayNo(first)}〜${displayNo(last)}`,
      got,
      total,
      complete: got === total,
      locked: !canPlay(save, first),
    };
  });
}

/** 全ワールドの星の合計。 */
export function totalStars(items: readonly WorldNavItem[]): { got: number; total: number } {
  return items.reduce((a, it) => ({ got: a.got + it.got, total: a.total + it.total }), { got: 0, total: 0 });
}

/**
 * いま見ているワールド。`tops` は見出しの位置(スクロールの箱の中身の座標、並び順)。
 * 見出しが `scrollTop + threshold` 以上に上にある(ちょうどの位置を含む)最後のワールド。どれもなければ最初のワールド。
 */
export function activeWorldId(tops: readonly { id: number; top: number }[], scrollTop: number, threshold: number): number | undefined {
  let active = tops[0]?.id;
  for (const t of tops) {
    if (t.top <= scrollTop + threshold) active = t.id;
  }
  return active;
}
