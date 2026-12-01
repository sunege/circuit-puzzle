// 「動かす」カード(T143)。選択肢で部品の値を変え、読み値を見る。
import { getLessonStage } from '../../learn/stages';
import { tweakBoard, tweakReadings } from '../../learn/tweak';
import type { TweakResult } from '../../learn/tweak';
import type { LessonCard } from '../../learn/types';
import { withStageFixtures } from '../../stages/types';
import { h } from '../dom';
import { staticBoardSvg } from '../staticBoard';
import type { CardContext } from './learnCards';
import { inline } from './learnText';
import { heatBadge, readingLine, tweakDone } from './learnTweakModel';

export function tweak(card: Extract<LessonCard, { kind: 'tweak' }>, ctx: CardContext): HTMLElement {
  const stage = getLessonStage(card.stage);
  const memo = new Map<number, { svg: SVGSVGElement; result: TweakResult }>();
  const tried = new Set<number>(ctx.done ? card.options.map((_, i) => i) : []);
  const compute = (i: number): { svg: SVGSVGElement; result: TweakResult } => {
    let m = memo.get(i);
    if (!m) {
      const board = tweakBoard(stage, card, i);
      m = { svg: staticBoardSvg(stage, withStageFixtures(stage, board), '回路の図'), result: tweakReadings(stage, card, board) };
      memo.set(i, m);
    }
    return m;
  };

  const figure = h('div', { class: 'learn-figure' });
  const readings = h('div', { class: 'learn-readings', role: 'status' });
  const hint = h('p', { class: 'learn-tweak-hint' }, 'ほかの値も試してみよう');
  const buttons = card.options.map((opt, i) => {
    const b = h('button', { class: 'learn-tweak-option', type: 'button', 'aria-pressed': 'false' }, opt.label);
    b.addEventListener('click', () => select(i));
    return b;
  });

  const select = (i: number): void => {
    const { svg, result } = compute(i);
    tried.add(i);
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    figure.replaceChildren(svg);
    const badge = heatBadge(result.heat);
    readings.className = `learn-readings${result.heat === 'ok' ? '' : ` ${result.heat}`}`;
    readings.replaceChildren(...result.readings.map((r) => h('p', { class: 'learn-reading' }, readingLine(r.label, r.text))));
    if (badge) readings.append(h('span', { class: `learn-heat ${result.heat}` }, badge));
    const done = tweakDone(tried);
    hint.hidden = done;
    if (done) ctx.onDone();
  };
  select(0);

  return h(
    'div',
    { class: 'learn-card' },
    h('h2', { class: 'learn-card-title' }, card.title),
    h('p', { class: 'learn-question' }, ...inline(card.prompt)),
    figure,
    h('div', { class: 'learn-tweak-options' }, ...buttons),
    readings,
    hint,
  );
}
