// 遊ぶ画面の上に常に出す目標の帯。短い目標(brief。なければ goal)と「詳細」ボタン。
// 「詳細」は下からのシートで目標の全文(goal)を出す(開くのは呼び出し側)。
import { kitLines } from '../../stages/kit';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';

export interface GoalBar {
  el: HTMLElement;
  destroy(): void;
}

/** 帯に出す文。短い目標があればそれ、なければ目標の全文。 */
export function goalLine(stage: Pick<StageDef, 'goal' | 'brief'>): string {
  return stage.brief ?? stage.goal;
}

/** 帯の文だけでは全文にならない(短い目標が全文と違う)とき true。 */
export function hasGoalDetail(stage: Pick<StageDef, 'goal' | 'brief'>): boolean {
  return stage.brief !== undefined && stage.brief !== stage.goal;
}

/** 「詳細」のシートの本文。部品セットの面は、目標文の下に部品の一覧(T258)。 */
export function goalBody(stage: StageDef): Node[] {
  const kit = kitLines(stage);
  return [
    h('p', { class: 'sheet-text' }, stage.goal),
    ...(kit.length === 0 ? [] : [h('h3', { class: 'sheet-kit-head' }, 'このステージの部品'), h('ul', { class: 'sheet-kit' }, ...kit.map((t) => h('li', {}, t)))]),
  ];
}

export function createGoalBar(stage: StageDef, onDetail: () => void): GoalBar {
  const line = goalLine(stage);
  const text = h('p', { class: 'goal-text' }, line);
  const more = h('button', { class: 'btn goal-more', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `目標の詳細: ${line}` }, '詳細');
  const el = h('div', { class: 'goal' }, text, more);
  text.addEventListener('click', () => {
    if (!more.hidden) onDetail();
  });
  more.addEventListener('click', onDetail);

  // 短い目標のない面は、文が 2 行に収まらない(末尾が … になる)ときだけ「詳細」を出す
  const always = hasGoalDetail(stage);
  const update = (): void => {
    more.hidden = !always && text.scrollHeight <= text.clientHeight + 1;
    el.classList.toggle('has-more', !more.hidden);
  };
  update();
  const observer = !always && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
  observer?.observe(text);
  return { el, destroy: () => observer?.disconnect() };
}
