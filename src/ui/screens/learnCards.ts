// 「学ぶ」のカード 1 枚の描き方(T142)。text・choice・number。tweak は learnTweak.ts(T143)、build は learnBuild.ts(T144)。
import { isNumberCorrect, parseNumberInput } from '../../learn/check';
import type { LessonCard } from '../../learn/types';
import { h } from '../dom';
import { answerText } from './learnModel';
import { figureEl } from './learnFigure';
import { tweak } from './learnTweak';
import { learnCalc } from './learnCalc';
import type { LearnCalcMemory } from './learnCalc';
import { build } from './learnBuild';
import { blockEl, inline } from './learnText';

type Card<K extends LessonCard['kind']> = Extract<LessonCard, { kind: K }>;

export interface CardContext {
  /** すでに済んでいるカードか(戻ったカードは済んだ状態で出す) */
  done: boolean;
  /** このカードが済んだとき */
  onDone: () => void;
  /** 「組む」カードの「盤で組む」: 単元の面へ行く(T144) */
  onBuild: (stageId: number) => void;
  /** 数値カードの電卓の開閉と式(カードをまたいで残す) */
  calc: LearnCalcMemory;
}

function titleEl(t: string): HTMLElement {
  return h('h2', { class: 'learn-card-title' }, t);
}

function text(card: Card<'text'>, ctx: CardContext): HTMLElement {
  ctx.onDone();
  return h('div', { class: 'learn-card' }, titleEl(card.title), figureEl(card.figure), ...card.body.map(blockEl));
}

/** 全部の選択肢に図があれば、図のタイルで並べる。 */
export function hasOptionFigures(card: Card<'choice'>): boolean {
  return card.options.length > 0 && card.options.every((o) => o.figure !== undefined);
}

function choice(card: Card<'choice'>, ctx: CardContext): HTMLElement {
  const tiled = hasOptionFigures(card);
  const list = h('div', { class: tiled ? 'learn-choices learn-choice-tiles' : 'learn-choices' });
  const tileWhy = h('p', { class: 'learn-why', role: 'status' });
  const buttons: HTMLButtonElement[] = [];
  const whys: HTMLElement[] = [];
  let solved = ctx.done;
  const answerBox = h('div', { class: 'learn-answer-figure' });
  answerBox.hidden = true;

  const lock = (): void => {
    for (const b of buttons) if (!b.classList.contains('right')) b.disabled = true;
  };
  const pick = (i: number): void => {
    const opt = card.options[i];
    const ok = opt.correct === true;
    buttons[i].classList.add(ok ? 'right' : 'wrong');
    buttons[i].setAttribute('aria-pressed', 'true');
    const why = tiled ? tileWhy : whys[i];
    why.replaceChildren(`${ok ? '正解。' : 'ちがいます。'}`, ...inline(opt.why));
    why.className = ok ? 'learn-why right' : 'learn-why wrong';
    if (ok) {
      solved = true;
      lock();
      if (card.answerFigure) {
        answerBox.replaceChildren(h('p', { class: 'learn-answer-label' }, '答えの図'), figureEl(card.answerFigure) ?? '');
        answerBox.hidden = false;
      }
      ctx.onDone();
    }
  };
  card.options.forEach((opt, i) => {
    const fig = tiled ? figureEl(opt.figure) : null;
    const b = tiled
      ? h('button', { class: 'learn-choice has-figure', type: 'button' }, h('span', { class: 'learn-choice-fig' }, fig), h('span', { class: 'learn-choice-label' }, ...inline(opt.label)))
      : h('button', { class: 'learn-choice', type: 'button' }, ...inline(opt.label));
    const why = h('p', { class: 'learn-why', role: 'status' });
    b.addEventListener('click', () => {
      if (!solved) pick(i);
    });
    buttons.push(b);
    whys.push(why);
    if (tiled) list.append(b);
    else list.append(h('div', { class: 'learn-choice-item' }, b, why));
  });
  // 戻ってきたカードは、正解を選んだ状態で出す
  if (ctx.done) {
    const i = card.options.findIndex((o) => o.correct === true);
    pick(i);
  }
  return h('div', { class: 'learn-card' }, titleEl(card.title), figureEl(card.figure), h('p', { class: 'learn-question' }, ...inline(card.question)), list, tiled ? tileWhy : null, card.answerFigure ? answerBox : null);
}

function number(card: Card<'number'>, ctx: CardContext): HTMLElement {
  const input = h('input', { class: 'learn-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': '答え' });
  const submit = h('button', { class: 'btn learn-answer', type: 'button' }, '答える');
  const reveal = h('button', { class: 'btn learn-reveal', type: 'button' }, '答えを見る');
  const feedback = h('div', { class: 'learn-feedback', role: 'status' });
  const calc = learnCalc(ctx.calc, (text) => {
    if (!solved) input.value = text;
  });
  let solved = false;

  const solve = (shown: boolean, ok: boolean): void => {
    solved = true;
    input.disabled = true;
    submit.disabled = true;
    reveal.hidden = true;
    calc.lockAnswer();
    feedback.replaceChildren(
      h('p', { class: ok ? 'learn-why right' : 'learn-why' }, shown ? answerText(card.answer, card.unit) : '正解!'),
      h('p', { class: 'learn-explain' }, ...inline(card.explain)),
      card.answerFigure ? h('div', { class: 'learn-answer-figure' }, h('p', { class: 'learn-answer-label' }, '答えの図'), figureEl(card.answerFigure) ?? '') : '',
    );
    ctx.onDone();
  };
  const answer = (): void => {
    if (solved) return;
    const v = parseNumberInput(input.value);
    if (v === null) {
      feedback.replaceChildren(h('p', { class: 'learn-why wrong' }, '数を入れてください'));
      return;
    }
    if (isNumberCorrect(card, v)) solve(false, true);
    else {
      feedback.replaceChildren(h('p', { class: 'learn-why wrong' }, 'ちがいます。', ...inline(card.hint)));
    }
  };
  submit.addEventListener('click', answer);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) answer();
  });
  reveal.addEventListener('click', () => solve(true, false));
  if (ctx.done) solve(true, false);

  return h(
    'div',
    { class: 'learn-card' },
    titleEl(card.title),
    figureEl(card.figure),
    h('p', { class: 'learn-question' }, ...inline(card.question)),
    h('div', { class: 'learn-answer-row' }, input, card.unit ? h('span', { class: 'learn-unit' }, card.unit) : null, submit),
    h('div', { class: 'learn-number-tools' }, reveal, calc.toggle),
    feedback,
    calc.panel,
  );
}

/** カード 1 枚の本体を作る。 */
export function renderCard(card: LessonCard, ctx: CardContext): HTMLElement {
  switch (card.kind) {
    case 'text':
      return text(card, ctx);
    case 'choice':
      return choice(card, ctx);
    case 'number':
      return number(card, ctx);
    case 'tweak':
      return tweak(card, ctx);
    case 'build':
      return build(card, ctx);
  }
}
