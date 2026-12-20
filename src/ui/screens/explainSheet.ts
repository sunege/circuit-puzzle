// 解説のシート(T343): 想定解の考え方と組み方を、カードを 1 枚ずつめくって見せる。
import type { BoardState } from '../../board/model';
import type { ExplainCompare, ExplainDef } from '../../learn/explain';
import type { LessonFigure } from '../../learn/types';
import { boardCost } from '../../stages/cost';
import { withStageFixtures } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { figureEl } from './learnFigure';
import { blockEl, inline } from './learnText';
import { costComparison } from './reference';

export interface ExplainOptions {
  stage: StageDef;
  explain: ExplainDef;
  /** コストを比べるプレイヤーのボード。なければ比べない。 */
  board: BoardState | null;
  /** 「このステージに効く単元」。なければ出さない。 */
  lessons: HTMLElement | null;
  /** 最初に開くカード(0 から)と、めくったときの知らせ。 */
  start: number;
  onCard(index: number): void;
  /** 右上と最後のカードのボタンの文字(「閉じる」「結果にもどる」)。 */
  backLabel: string;
  /** そのボタンで閉じたあとに呼ばれる(Esc・外側のタップでは呼ばない)。 */
  onBack(): void;
}

const drawn = new WeakSet<LessonFigure>(); // 1 度描いた図は計算の結果が残っているので、すぐ描ける

/** 図の場所。計算に時間のかかる面があるので、初めての図は「計算中…」を見せてから描く。 */
function figureSlot(): { el: HTMLElement; show(figure: LessonFigure): void } {
  const el = h('div', { class: 'explain-figure' });
  let current: LessonFigure | null = null;
  const draw = (figure: LessonFigure): void => {
    const fig = figureEl(figure);
    el.replaceChildren(...(fig ? [fig] : []));
    el.style.removeProperty('min-height');
    drawn.add(figure);
  };
  return {
    el,
    show: (figure) => {
      current = figure;
      if (drawn.has(figure)) return draw(figure);
      if (el.offsetHeight > 0) el.style.minHeight = `${el.offsetHeight}px`; // 見比べを切り替えるとき、下の文が動かないように
      el.replaceChildren(h('p', { class: 'explain-wait' }, '計算中…'));
      // 文と「計算中…」が画面に出てから計算する
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (current === figure && el.isConnected) draw(figure);
        }),
      );
    },
  };
}

function compareEl(items: readonly ExplainCompare[]): HTMLElement {
  const slot = figureSlot();
  const note = h('p', { role: 'status' });
  const own = h('div', {});
  const buttons = items.map((item, i) => {
    const b = h('button', { class: 'learn-tweak-option', type: 'button' }, item.label);
    b.addEventListener('click', () => select(i));
    return b;
  });
  const select = (i: number): void => {
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    slot.show(items[i].figure);
    note.replaceChildren(...inline(items[i].note));
    own.replaceChildren(...(items[i].body ?? []).map(blockEl));
  };
  select(0);
  return h('div', {}, h('div', { class: 'learn-tweak-options' }, ...buttons), slot.el, note, own);
}

export function showExplain(host: HTMLElement, opts: ExplainOptions): Sheet {
  const { stage, explain } = opts;
  const last = explain.cards.length - 1;
  const counter = h('span', { class: 'explain-count', 'aria-live': 'polite' });
  const body = h('div', { class: 'explain-body' });
  const prev = h('button', { class: 'btn', type: 'button' }, 'もどる');
  const next = h('button', { class: 'btn btn-primary', type: 'button' });

  const footer = (): HTMLElement => {
    const refCost = boardCost(withStageFixtures(stage, stage.reference));
    const cost = opts.board ? `コスト: ${costComparison(refCost, boardCost(opts.board))}` : '';
    return h('div', { class: 'explain-foot' }, h('p', {}, `これは一例です。ほかの組み方でも、目標に合えば正解です。${cost}`), opts.lessons);
  };

  let at = 0;
  const show = (to: number): void => {
    at = Math.max(0, Math.min(last, to));
    opts.onCard(at);
    const card = explain.cards[at];
    counter.textContent = `${at + 1} / ${last + 1}`;
    next.textContent = at === last ? opts.backLabel : '次へ';
    prev.disabled = at === 0;
    if (prev.disabled && sheet) next.focus(); // 押せなくなった「もどる」にフォーカスを残さない
    const slot = card.figure ? figureSlot() : null;
    body.replaceChildren(
      h(
        'div',
        { class: 'learn-card' },
        h('h3', { class: 'learn-card-title' }, card.title),
        slot?.el,
        card.compare ? compareEl(card.compare) : null,
        ...card.body.map(blockEl),
        at === last ? footer() : null,
      ),
    );
    if (card.figure) slot?.show(card.figure);
    body.scrollTop = 0;
  };
  prev.addEventListener('click', () => show(at - 1));
  next.addEventListener('click', () => {
    if (at < last) return show(at + 1);
    sheet?.close();
    opts.onBack();
  });

  let sheet: Sheet | null = null;
  show(opts.start);
  sheet = openSheet(host, {
    title: `解説『${stage.circuitName}』`,
    className: 'explain',
    body: [body, h('div', { class: 'explain-nav' }, prev, counter, next)],
    corner: { label: opts.backLabel, onClick: opts.onBack },
    actions: [],
    // ← → でめくる。端では何もしない(閉じるのはボタンだけ)
    onKey: (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step === 0 || e.altKey || e.ctrlKey || e.metaKey) return false;
      if (at + step >= 0 && at + step <= last) show(at + step);
      return true;
    },
  });
  next.focus();
  return sheet;
}
