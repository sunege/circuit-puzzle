// 「学ぶ」の画面(T142)。lessonId が null なら単元の一覧、あればその単元のカード。
import { allChapters, chapterOf, lessonNo } from '../../learn/chapters';
import { isLearned, learnedCount } from '../../learn/progress';
import { chapterNavItems, learnedText } from '../chapterNav';
import { h } from '../dom';
import { sumItems } from '../sectionNav';
import { clearLearnFocus, gotoLearn } from '../state';
import type { AppStore, MountScreen } from '../state';
import { homeHeader } from './homeHeader';
import { chapterCountText } from './learnModel';
import { mountLesson } from './learnLesson';
import { createSectionNav } from './sectionNavView';

function lessonRow(store: AppStore, chapterIdx: number, lessonIdx: number): HTMLElement {
  const lesson = allChapters()[chapterIdx].lessons[lessonIdx];
  const learned = isLearned(store.getState().save, lesson.id);
  const b = h(
    'button',
    { class: learned ? 'learn-lesson learned' : 'learn-lesson', type: 'button', 'data-lesson-id': lesson.id },
    h('span', { class: 'learn-no' }, lessonNo(lesson.id)),
    h(
      'span',
      { class: 'learn-lesson-text' },
      h('span', { class: 'learn-lesson-title' }, lesson.title),
      h('span', { class: 'learn-lesson-lead' }, lesson.lead),
      lesson.prereq ? h('span', { class: 'learn-prereq' }, `前提: ${lesson.prereq.map(lessonNo).join('・')}`) : null,
    ),
    learned ? h('span', { class: 'learn-check', 'aria-label': '修了' }, '✓') : null,
  );
  b.addEventListener('click', () => gotoLearn(store, lesson.id));
  return b;
}

function chapterSection(store: AppStore, chapterIdx: number): HTMLElement {
  const chapter = allChapters()[chapterIdx];
  const count = learnedCount(store.getState().save, chapter);
  const done = count === chapter.lessons.length;
  const headId = `learn-chapter-${chapter.id}`;
  return h(
    'section',
    { class: 'learn-chapter', 'aria-labelledby': headId },
    h(
      'h2',
      { class: 'learn-chapter-head', id: headId },
      h('span', { class: 'learn-chapter-title' }, `第 ${chapter.id} 章 ${chapter.title}${done ? ' ✓' : ''}`),
      h('span', { class: 'learn-chapter-count' }, chapterCountText(count, chapter.lessons)),
    ),
    h('p', { class: 'learn-chapter-lead' }, chapter.lead),
    h('div', { class: 'learn-chapter-body' }, ...chapter.lessons.map((_, i) => lessonRow(store, chapterIdx, i))),
  );
}

/** 応用編の区切り。最初の応用編の章の前に出す(T317)。 */
function appliedPartHead(): HTMLElement {
  return h(
    'div',
    { class: 'learn-part' },
    h('h2', { class: 'learn-part-head' }, '応用編'),
    h('p', { class: 'learn-part-lead' }, '応用編では数学の力を借りて回路を解析していきます。微分・積分・複素数など解析に必要な数学の解説も入れてあります。最初の「回路の定理」は四則と連立方程式だけで読めますが、そのあとは、数学の章から読むとわかりやすくなります。'),
  );
}

function chapterList(store: AppStore): HTMLElement[] {
  const chapters = allChapters();
  const firstApplied = chapters.findIndex((c) => c.applied);
  return chapters.flatMap((_, i) => (i === firstApplied ? [appliedPartHead(), chapterSection(store, i)] : [chapterSection(store, i)]));
}

function mountList(root: HTMLElement, store: AppStore): () => void {
  const list = h('div', { class: 'learn-list' });
  const nav = createSectionNav(list, {
    ariaLabel: '章の目次',
    headSelector: '.learn-chapter-head[id^="learn-chapter-"]',
    idOfHead: (head) => Number(head.id.slice('learn-chapter-'.length)),
    label: (it) => `第 ${it.id} 章 ${it.title} ${it.sub} ${learnedText(it)}${it.complete ? '(全部修了)' : ''}`,
    statText: (it) => `${it.got} / ${it.total}`, // 上の合計が「修了」なので、行は数だけ(題の幅を残す)
  });
  const renderList = (): void => {
    const save = store.getState().save;
    list.replaceChildren(...chapterList(store));
    const items = chapterNavItems(save, allChapters());
    const sum = sumItems(items);
    nav.render(items, { text: learnedText(sum), label: `単元の修了 ${sum.got} / ${sum.total}` });
  };
  renderList();

  const header = homeHeader(store, () => screen, 'learn');
  const screen = h(
    'div',
    { class: 'screen learn-screen learn-list-screen home-look' },
    header.el,
    // 目次と一覧(幅 900 px 以上は左右に、未満は目次のバーが上。T236)
    h('div', { class: 'stage-body' }, nav.el, list),
    header.bottomNav,
  );
  root.append(screen);

  // パズルの「学ぶ」からはその章の見出しを上に、単元から戻ったときはその単元の行を中ほどに(T236)。ホームの行き先のボタンからは一番上
  const focus = store.getState().learn?.focus;
  if (focus) {
    clearLearnFocus(store);
    requestAnimationFrame(() => {
      if ('chapter' in focus) nav.jump(focus.chapter);
      else {
        list.querySelector(`[data-lesson-id="${focus.lesson}"]`)?.scrollIntoView({ block: 'center' });
        nav.pin(chapterOf(focus.lesson).id);
      }
    });
  } else requestAnimationFrame(() => nav.sync());

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save === prev.save) return;
    header.setCoins(state.save.coins);
    renderList();
  });
  return () => {
    unsubscribe();
    header.destroy();
    nav.destroy();
    screen.remove();
  };
}

export const mountLearn: MountScreen = (root, store) => {
  const id = store.getState().learn?.lessonId ?? null;
  return id === null ? mountList(root, store) : mountLesson(root, store, id);
};
