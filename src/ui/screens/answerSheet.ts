// ブラックボックスの面の「答える」(T106): 選択肢のシート、正解の演出、答えた回数・測った回数(盤面を出たら 0。セーブしない)。
import { answerStars, isCorrectChoice } from '../../stages/blackBox';
import type { BlackBoxDef } from '../../stages/blackBox';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import type { AnswerClear } from './playPass';

/** 正解のスタンプを出してから結果へ進むまで [ms]。 */
export const CORRECT_HOLD_MS = 1200;
export const CORRECT_HOLD_REDUCED_MS = 600;
export const WRONG_TEXT = 'ちがいます';

/** ヘッダーの「測った回数 2 / 4」。 */
export function measureCountText(measures: number, budget: number): string {
  return `測った回数 ${measures} / ${budget}`;
}

export interface AnswerFlowOptions {
  box: BlackBoxDef;
  /** シートを出す画面(正解のスタンプもここに出す)。 */
  screen: HTMLElement;
  answerButton: HTMLButtonElement;
  countEl: HTMLElement;
  openOverlay(make: () => Sheet): void;
  /** 正解の演出のあと。 */
  onCorrect(answer: AnswerClear): void;
}

export interface AnswerFlow {
  /** 「出力」で測定したとき(回数を 1 増やす)。 */
  measured(): void;
  destroy(): void;
}

const reducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createAnswerFlow(opts: AnswerFlowOptions): AnswerFlow {
  const { box } = opts;
  let measures = 0;
  let tries = 0;
  let timer = 0;
  const syncCount = (): void => {
    // 狭い画面に収まるよう 2 段で(「測った回数」/「2 / 4」)
    opts.countEl.replaceChildren(h('span', {}, '測った回数'), h('span', { class: 'measure-count-n' }, `${measures} / ${box.measureBudget}`));
    opts.countEl.setAttribute('aria-label', measureCountText(measures, box.measureBudget));
    opts.countEl.classList.toggle('over', measures > box.measureBudget);
  };
  syncCount();

  const correct = (): void => {
    const stamp = h('div', { class: 'answer-stamp', role: 'status' }, '正解!');
    opts.screen.append(stamp);
    const answer: AnswerClear = { stars: answerStars(tries, measures, box.measureBudget), tries, measures, budget: box.measureBudget };
    timer = window.setTimeout(() => {
      timer = 0;
      stamp.remove();
      opts.onCorrect(answer);
    }, reducedMotion() ? CORRECT_HOLD_REDUCED_MS : CORRECT_HOLD_MS);
  };

  const open = (): void => {
    if (timer) return;
    let sheet: Sheet | null = null;
    const feedback = h('p', { class: 'answer-feedback', role: 'status' });
    const choose = (index: number, button: HTMLButtonElement): void => {
      tries++;
      if (isCorrectChoice(box, index)) {
        sheet?.close();
        correct();
        return;
      }
      // 不正解: シートを揺らして「ちがいます」。選んだ答えは押せなくする
      button.disabled = true;
      button.classList.add('wrong');
      feedback.textContent = `${WRONG_TEXT}(${tries} 回目)`;
      const panel = sheet?.el.querySelector<HTMLElement>('.sheet');
      if (panel) {
        panel.classList.remove('shake');
        void panel.offsetWidth; // 揺れを最初から
        panel.classList.add('shake');
      }
    };
    const list = h(
      'div',
      { class: 'answer-choices' },
      ...box.choices.map((c, i) => {
        const b = h('button', { class: 'btn answer-choice', type: 'button', 'data-choice': String(i) }, c.label);
        b.addEventListener('click', () => choose(i, b));
        return b;
      }),
    );
    opts.openOverlay(() => {
      sheet = openSheet(opts.screen, {
        title: '箱の中身は?',
        className: 'answer',
        body: [h('p', { class: 'sheet-text' }, `測った回数 ${measures} 回。選んで答えます。`), list, feedback],
        actions: [{ label: '閉じる', onClick: () => {} }],
      });
      return sheet;
    });
  };
  opts.answerButton.addEventListener('click', open);

  return {
    measured() {
      measures++;
      syncCount();
    },
    destroy() {
      window.clearTimeout(timer);
      timer = 0;
      opts.screen.querySelector('.answer-stamp')?.remove();
    },
  };
}
