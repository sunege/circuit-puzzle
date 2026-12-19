// 面のカードの部品(T110 で stageSelect.ts から切り出し): サムネイルと星の表示。
import type { StageStars } from '../../game/progress';
import type { StageDef } from '../../stages/types';
import { s } from '../board/svg';
import { h } from '../dom';
import { createDrawQueue } from '../drawQueue';
import { stageThumb, THUMB_H, THUMB_W } from '../thumb';
import { remainingStarsText } from './result';

const STAR_KEYS = ['clear', 'precision', 'cost'] as const;

/** 描き終えたサムネイル。面ごとに 1 回だけ作り、描き直しのたびに複製する(getTarget もメモ化されている)。 */
const thumbCache = new Map<StageDef, SVGSVGElement>();
/** まだ描いていない空の枠 → その面。 */
const blanks = new WeakMap<Element, StageDef>();

function drawThumb(stage: StageDef): SVGSVGElement {
  let svg = thumbCache.get(stage);
  if (!svg) {
    svg = stageThumb(stage);
    thumbCache.set(stage, svg);
  }
  return svg.cloneNode(true) as SVGSVGElement;
}

/** 見えている枠を 1 枚ずつ描く。1 枚ごとに画面を更新させる(rAF の直後の setTimeout は、その回の描画のあとに走る)。 */
const queue = createDrawQueue<Element>(
  (blank) => {
    const stage = blanks.get(blank);
    observer?.unobserve(blank);
    if (stage && blank.isConnected) blank.replaceWith(drawThumb(stage));
  },
  (run) => requestAnimationFrame(() => setTimeout(run, 0)),
);

let observer: IntersectionObserver | null = null;
function watch(blank: Element): void {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) queue.add(e.target);
        else queue.remove(e.target); // 描く前に通り過ぎた
      }
    },
    { scrollMargin: '150px' }, // カード 1 段ぶん手前から描き始める(対応しないブラウザでは見えてから)
  );
  observer.observe(blank);
}

/**
 * 面のサムネイル。描くには想定解のシミュレーションが要り、全部の面で約 2 秒かかるので、
 * まだ描いていない面は空の枠を返し、画面に見えたときに中身と差し替える。
 */
export function thumbOf(stage: StageDef): SVGSVGElement {
  if (thumbCache.has(stage)) return drawThumb(stage);
  const blank = s('svg', { class: 'thumb', viewBox: `0 0 ${THUMB_W} ${THUMB_H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  blanks.set(blank, stage);
  watch(blank);
  return blank;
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
