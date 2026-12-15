// 単元の画面: カードを 1 枚ずつ進め、最後にまとめ(T142)。
import { getLesson, lessonNo, nextLessonId } from '../../learn/chapters';
import { isLearned } from '../../learn/progress';
import { canPlay } from '../../game/progress';
import { getStage } from '../../stages';
import { displayNo } from '../../stages/worlds';
import { h } from '../dom';
import { finishLesson, gotoLearn, gotoLessonStage, gotoStage, markCardDone, returnToStage, setLearnCard } from '../state';
import type { AppStore } from '../state';
import { createLearnCalcMemory } from './learnCalc';
import { renderCard } from './learnCards';
import { inline } from './learnText';
import { canAdvance, counterText, progressRatio } from './learnModel';
import { lockText } from './stageSelect';

export function mountLesson(root: HTMLElement, store: AppStore, lessonId: string): () => void {
  const lesson = getLesson(lessonId);
  const total = lesson.cards.length;
  const learn = (): { card: number; done: number[] } => store.getState().learn ?? { card: 0, done: [] };
  let earned = 0;
  const calc = createLearnCalcMemory();
  // ヒントから来たなら、← とまとめで元の面へ戻る(T237)
  const returnStage = store.getState().learn?.returnStage;

  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': returnStage !== undefined ? 'パズルへ戻る' : '一覧へ' }, '←');
  back.addEventListener('click', () => (returnStage !== undefined ? returnToStage(store) : gotoLearn(store)));
  const counter = h('span', { class: 'learn-counter' });
  const bar = h('div', { class: 'learn-progress-bar' });
  const progress = h('div', { class: 'learn-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total) }, bar);
  const body = h('div', { class: 'learn-body' });
  const prev = h('button', { class: 'btn learn-prev', type: 'button' }, 'もどる');
  const next = h('button', { class: 'btn learn-next', type: 'button' }, '次へ');
  const nav = h('div', { class: 'learn-nav' }, prev, next);
  const screen = h(
    'div',
    { class: 'screen learn-screen learn-lesson-screen' },
    h('header', { class: 'header' }, back, h('h1', { class: 'header-title' }, `${lessonNo(lesson.id)} ${lesson.title}`), counter),
    progress,
    body,
    nav,
  );
  root.append(screen);

  const paint = (): void => {
    const { card, done } = learn();
    const summary = card >= total;
    counter.textContent = counterText(card, total);
    const ratio = summary ? 1 : progressRatio(done, total);
    bar.style.width = `${Math.round(ratio * 100)}%`;
    progress.setAttribute('aria-valuenow', String(summary ? total : done.length));
    prev.hidden = card === 0;
    nav.hidden = summary;
    next.disabled = !canAdvance(done, card);
  };

  const showSummary = (): void => {
    const save = store.getState().save;
    const nextId = nextLessonId(lesson.id);
    const stageButtons = lesson.stages.map((id) => {
      const playable = canPlay(save, id);
      const b = h(
        'button',
        { class: playable ? 'btn learn-stage' : 'btn learn-stage locked', type: 'button' },
        h('span', { class: 'learn-stage-name' }, `ステージ ${displayNo(id)} ${getStage(id).title}`),
        playable ? null : h('span', { class: 'learn-stage-lock' }, `🔒 ${lockText(id)}`),
      );
      if (playable) b.addEventListener('click', () => gotoStage(store, id));
      else b.disabled = true;
      return b;
    });
    const toList = h('button', { class: 'btn', type: 'button' }, '一覧へ');
    toList.addEventListener('click', () => gotoLearn(store));
    const nextBtn = nextId ? h('button', { class: 'btn learn-next', type: 'button' }, '次の単元へ') : null;
    nextBtn?.addEventListener('click', () => gotoLearn(store, nextId, undefined, returnStage));
    const toStage = returnStage !== undefined ? h('button', { class: 'btn learn-return-stage', type: 'button' }, 'パズルに戻る') : null;
    toStage?.addEventListener('click', () => returnToStage(store));
    body.replaceChildren(
      h(
        'div',
        { class: 'learn-card learn-summary' },
        h('h2', { class: 'learn-summary-head' }, 'まとめ'),
        h('ul', {}, ...lesson.summary.map((s) => h('li', {}, ...inline(s)))),
        earned > 0 ? h('p', { class: 'learn-reward' }, `+${earned} コイン`) : null,
        stageButtons.length > 0 ? h('div', { class: 'learn-stages' }, h('h3', {}, 'これで解ける'), ...stageButtons) : null,
        h('div', { class: 'learn-summary-nav' }, nextBtn, toStage, toList),
      ),
    );
  };

  // 前提の単元があれば、1 枚目のカードの上に出す(鍵はかけない。T317)
  const prereqBox = (ids: readonly string[]): HTMLElement => {
    const save = store.getState().save;
    const buttons = ids.map((id) => {
      const b = h(
        'button',
        { class: 'btn learn-prereq-open', type: 'button' },
        `${lessonNo(id)} ${getLesson(id).title}`,
        isLearned(save, id) ? h('span', { class: 'learn-check', 'aria-label': '修了' }, '✓') : null,
      );
      b.addEventListener('click', () => gotoLearn(store, id));
      return b;
    });
    return h('div', { class: 'learn-prereq-box' }, h('p', { class: 'learn-prereq-head' }, '先に読むとわかりやすい単元'), ...buttons);
  };

  const show = (): void => {
    const { card, done } = learn();
    body.scrollTop = 0;
    if (card >= total) {
      showSummary();
    } else {
      const el = renderCard(lesson.cards[card], {
        done: done.includes(card),
        onDone: () => {
          markCardDone(store, card);
          paint();
        },
        onBuild: (stageId) => gotoLessonStage(store, stageId),
        calc,
      });
      body.replaceChildren(...(card === 0 && lesson.prereq ? [prereqBox(lesson.prereq), el] : [el]));
    }
    paint();
  };

  const go = (card: number): void => {
    if (card >= total) earned += finishLesson(store);
    setLearnCard(store, card);
    show();
  };
  prev.addEventListener('click', () => go(learn().card - 1));
  next.addEventListener('click', () => go(learn().card + 1));
  show();

  return () => screen.remove();
}
