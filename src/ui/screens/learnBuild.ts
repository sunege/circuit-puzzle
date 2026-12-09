// 「組む」カード(T144)。固定部品だけの図と「盤で組む」。単元の面に合格すると済む(済んだかは state の done で決まる)。
import type { LessonCard } from '../../learn/types';
import { h } from '../dom';
import { figureEl } from './learnFigure';
import type { CardContext } from './learnCards';
import { inline } from './learnText';

export function build(card: Extract<LessonCard, { kind: 'build' }>, ctx: CardContext): HTMLElement {
  const figure = figureEl({ kind: 'circuit', stage: card.stage, show: 'fixed' });
  const button = ctx.done
    ? h('button', { class: 'btn learn-build-again', type: 'button' }, 'もう一度組む')
    : h('button', { class: 'btn btn-primary learn-build', type: 'button' }, 'ボードで組む');
  button.addEventListener('click', () => ctx.onBuild(card.stage));
  const action = ctx.done
    ? h('div', { class: 'learn-build-done' }, h('p', { class: 'learn-why right', role: 'status' }, 'できた!'), button)
    : button;
  return h('div', { class: 'learn-card' }, h('h2', { class: 'learn-card-title' }, card.title), h('p', { class: 'learn-question' }, ...inline(card.prompt)), figure, action);
}
