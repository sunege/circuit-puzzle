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

const STAR_PATH = 'M12 3.2 L14.6 8.9 L20.8 9.6 L16.2 13.8 L17.5 19.9 L12 16.8 L6.5 19.9 L7.8 13.8 L3.2 9.6 L9.4 8.9 Z';

/** 錠前の絵(絵文字は OS で見え方が変わるので使わない)。色は文字の色。 */
export function lockIcon(): SVGSVGElement {
  return s(
    'svg',
    { class: 'stage-lock-svg', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    s('path', { d: 'M7.5 11 V8 a4.5 4.5 0 0 1 9 0 V11', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }),
    s('rect', { x: 5, y: 10.5, width: 14, height: 10.5, rx: 2.5, fill: 'currentColor' }),
  );
}

/** 星 1 つの絵(取った星は `.on`)。 */
export function starIcon(on: boolean): SVGSVGElement {
  return s('svg', { class: on ? 'stage-star on' : 'stage-star', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: STAR_PATH }));
}

/** 星 3 つ。「クリア済み」と残りの星(「あと: …」)は `aria-label` に入れる。 */
export function starsView(cleared: boolean, stars: StageStars | undefined): HTMLElement {
  const got = STAR_KEYS.filter((k) => stars?.[k]).length;
  const label = [cleared ? 'クリア済み' : null, `星 ${got} / 3`, remainingStarsText(cleared, stars)].filter(Boolean).join('、');
  return h(
    'span',
    { class: 'stage-stars', role: 'img', 'aria-label': label },
    ...STAR_KEYS.map((k) => starIcon(stars?.[k] === true)),
  );
}
