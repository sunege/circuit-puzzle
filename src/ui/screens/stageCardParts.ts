// 面のカードの部品(T110 で stageSelect.ts から切り出し): サムネイルと星の表示。
import type { StageStars } from '../../game/progress';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { stageThumb } from '../thumb';
import { remainingStarsText } from './result';

const STAR_KEYS = ['clear', 'precision', 'cost'] as const;

/** サムネイルは面ごとに 1 回だけ作り、描き直しのたびに複製する(getTarget もメモ化されている)。 */
const thumbCache = new Map<StageDef, SVGSVGElement>();
export function thumbOf(stage: StageDef): SVGSVGElement {
  let svg = thumbCache.get(stage);
  if (!svg) {
    svg = stageThumb(stage);
    thumbCache.set(stage, svg);
  }
  return svg.cloneNode(true) as SVGSVGElement;
}

/** 星 3 つと「あと: …」(クリア済みで星がそろっていないとき)。 */
export function starsView(cleared: boolean, stars: StageStars | undefined): HTMLElement {
  const got = STAR_KEYS.filter((k) => stars?.[k]).length;
  const star = h(
    'span',
    { class: 'stage-stars', role: 'img', 'aria-label': `星 ${got} / 3` },
    ...STAR_KEYS.map((k) => h('span', { class: stars?.[k] ? 'on' : 'off' }, stars?.[k] ? '★' : '☆')),
  );
  const rest = remainingStarsText(cleared, stars);
  return h('span', { class: 'stage-progress' }, star, rest ? h('span', { class: 'stage-rest' }, rest) : null);
}
