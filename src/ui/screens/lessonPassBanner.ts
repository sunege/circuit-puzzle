// 単元の盤の合格の帯(T178)。結果シートの代わりに、目標の文の下へ「できた!」を出す。盤やグラフは覆わない。
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { markCardDone, returnToLesson } from '../state';
import type { AppStore } from '../state';

export interface LessonPassBannerOpts {
  stage: StageDef;
  /** 帯を差し込む画面(`.goal` の直後に置く)。 */
  screen: HTMLElement;
  onReference(): void;
  onReturn(): void;
}

/** 「できた!」の帯を作る。すでに出ていれば何もしない。 */
export function showLessonPassBanner({ stage, screen, onReference, onReturn }: LessonPassBannerOpts): void {
  if (screen.querySelector('.lesson-pass')) return;
  const ref = h('button', { class: 'btn', type: 'button' }, '想定解を見る');
  const back = h('button', { class: 'btn btn-primary', type: 'button' }, '単元にもどる');
  ref.addEventListener('click', onReference);
  back.addEventListener('click', onReturn);
  const el = h(
    'div',
    { class: 'lesson-pass', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'lesson-pass-text' }, h('strong', {}, '✓ できた!'), h('span', {}, `これは『${stage.circuitName}』です`)),
    h('div', { class: 'lesson-pass-actions' }, ref, back),
  );
  const goal = screen.querySelector('.goal');
  if (goal) goal.after(el);
  else screen.prepend(el);
}

/** 単元の面の合格: 今のカードを済みにして、帯を出す(結果シートは出さない)。 */
export function completeLessonPass(store: AppStore, card: () => void): void {
  const learn = store.getState().learn;
  if (learn) markCardDone(store, learn.card);
  card();
}

/** 帯の「単元にもどる」。 */
export const leaveLessonPass = (store: AppStore): void => returnToLesson(store, true);
