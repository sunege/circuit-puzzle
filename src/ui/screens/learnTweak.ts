// 「動かす」カード(T143)。選択肢で部品の値を変え、読み値を見る。
import { getLessonStage } from '../../learn/stages';
import { tweakBoard, tweakReadings } from '../../learn/tweak';
import type { TweakResult } from '../../learn/tweak';
import type { LessonCard } from '../../learn/types';
import { withStageFixtures } from '../../stages/types';
import { h } from '../dom';
import { lessonBoardSvg } from '../learnCircuit';
import { PHONE_BOX, PHONE_TWEAK_WAVE_BOX } from '../learnFigFont';
import type { CardContext } from './learnCards';
import { inline } from './learnText';
import { heatBadge, readingLine, tweakDone, waveRoles } from './learnTweakModel';
import { tweakWaveCard } from './learnTweakWave';

export function tweak(card: Extract<LessonCard, { kind: 'tweak' }>, ctx: CardContext): HTMLElement {
  const stage = getLessonStage(card.stage);
  const memo = new Map<number, { svg: SVGSVGElement; result: TweakResult }>();
  const tried = new Set<number>(ctx.done ? card.options.map((_, i) => i) : []);
  // 波形つきは図の高さの上限が低い(learnWave.css)ので、その箱で文字の大きさを決める
  const box = card.view === 'wave' ? PHONE_TWEAK_WAVE_BOX : PHONE_BOX;
  const compute = (i: number): { svg: SVGSVGElement; result: TweakResult } => {
    let m = memo.get(i);
    if (!m) {
      const board = tweakBoard(stage, card, i);
      m = { svg: lessonBoardSvg(stage, withStageFixtures(stage, board), undefined, box).svg, result: tweakReadings(stage, card, board) };
      memo.set(i, m);
    }
    return m;
  };

  const wave = card.view === 'wave' ? tweakWaveCard(stage, card) : null;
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
    wave?.show(waveRoles(card.options.length, tried, i, false));
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    figure.replaceChildren(svg);
    if (!wave) {
      const badge = heatBadge(result.heat);
      readings.className = `learn-readings${result.heat === 'ok' ? '' : ` ${result.heat}`}`;
      readings.replaceChildren(...result.readings.map((r) => h('p', { class: 'learn-reading' }, readingLine(r.label, r.text))));
      if (badge) readings.append(h('span', { class: `learn-heat ${result.heat}` }, badge));
    }
    const done = tweakDone(tried);
    hint.hidden = done;
    if (done) ctx.onDone();
  };
  select(0);
  if (ctx.done) wave?.show(waveRoles(card.options.length, tried, 0, true));

  return h(
    'div',
    { class: `learn-card${wave ? ' learn-tweak-wave' : ''}` },
    h('h2', { class: 'learn-card-title' }, card.title),
    h('p', { class: 'learn-question' }, ...inline(card.prompt)),
    figure,
    h('div', { class: 'learn-tweak-options' }, ...buttons),
    wave ? wave.el : readings,
    hint,
  );
}
