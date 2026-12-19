// 【見本】解説のシート: 想定解の考え方と組み方を、カードを 1 枚ずつめくって見せる。
import type { BoardState } from '../../board/model';
import type { ExplainCard, ExplainDef } from '../../learn/explain';
import { boardCost } from '../../stages/cost';
import { withStageFixtures } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { figureEl } from './learnFigure';
import { blockEl } from './learnText';
import { costComparison } from './reference';

export interface ExplainOptions {
  stage: StageDef;
  explain: ExplainDef;
  /** コストを比べるプレイヤーのボード。なければ比べない。 */
  board: BoardState | null;
  /** 「このステージに効く単元」。なければ出さない。 */
  lessons: HTMLElement | null;
  backLabel: string;
  onBack(): void;
}

function compareEl(items: NonNullable<ExplainCard['compare']>): HTMLElement {
  const figure = h('div', {});
  const note = h('p', { role: 'status' });
  const buttons = items.map((item, i) => {
    const b = h('button', { class: 'learn-tweak-option', type: 'button' }, item.label);
    b.addEventListener('click', () => select(i));
    return b;
  });
  const select = (i: number): void => {
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    figure.replaceChildren(...[figureEl(items[i].figure)].filter((x) => x !== null));
    note.textContent = items[i].note;
  };
  select(0);
  return h('div', {}, h('div', { class: 'learn-tweak-options' }, ...buttons), figure, note);
}

export function showExplain(host: HTMLElement, opts: ExplainOptions): Sheet {
  const { stage, explain } = opts;
  const total = explain.cards.length;
  const counter = h('span', { class: 'explain-count', 'aria-live': 'polite' });
  const body = h('div', { class: 'explain-body' });
  const prev = h('button', { class: 'btn', type: 'button' }, 'もどる');
  const next = h('button', { class: 'btn btn-primary', type: 'button' }, '次へ');

  const footer = (): HTMLElement => {
    const refCost = boardCost(withStageFixtures(stage, stage.reference));
    const cost = opts.board ? `コスト: ${costComparison(refCost, boardCost(opts.board))}` : '';
    return h('div', { class: 'explain-foot' }, h('p', {}, `これは一例です。ほかの組み方でも、目標に合えば正解です。${cost}`), opts.lessons);
  };

  let at = 0;
  const show = (to: number): void => {
    at = to;
    const card = explain.cards[at];
    counter.textContent = `${at + 1} / ${total}`;
    prev.disabled = at === 0;
    next.disabled = at === total - 1;
    body.replaceChildren(
      h(
        'div',
        { class: 'learn-card' },
        h('h3', { class: 'learn-card-title' }, card.title),
        figureEl(card.figure),
        card.compare ? compareEl(card.compare) : null,
        ...card.body.map(blockEl),
        at === total - 1 ? footer() : null,
      ),
    );
    body.scrollTop = 0;
  };
  prev.addEventListener('click', () => show(at - 1));
  next.addEventListener('click', () => show(at + 1));
  show(0);

  return openSheet(host, {
    title: `解説『${stage.circuitName}』`,
    className: 'explain',
    body: [body, h('div', { class: 'explain-nav' }, prev, counter, next)],
    actions: [{ label: opts.backLabel, onClick: opts.onBack }],
  });
}
