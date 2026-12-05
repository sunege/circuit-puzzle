// 「学ぶ」の画面(T142)。lessonId が null なら単元の一覧、あればその単元のカード。
import { allChapters, chapterOf, lessonNo } from '../../learn/chapters';
import { isLearned, learnedCount } from '../../learn/progress';
import { chapterNavItems, learnedText } from '../chapterNav';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import type { Sheet } from '../sheet';
import { sumItems } from '../sectionNav';
import { clearLearnFocus, gotoLearn, gotoShop } from '../state';
import type { AppStore, MountScreen } from '../state';
import { openDataSheet } from './dataSheet';
import { homeTabs } from './homeTabs';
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
    h('span', { class: 'learn-lesson-text' }, h('span', { class: 'learn-lesson-title' }, lesson.title), h('span', { class: 'learn-lesson-lead' }, lesson.lead)),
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

function mountList(root: HTMLElement, store: AppStore): () => void {
  const list = h('div', { class: 'learn-list' });
  const nav = createSectionNav(list, {
    ariaLabel: '章の目次',
    headSelector: '.learn-chapter-head[id^="learn-chapter-"]',
    idOfHead: (head) => Number(head.id.slice('learn-chapter-'.length)),
    label: (it) => `第 ${it.id} 章 ${it.title} ${it.sub} ${learnedText(it)}${it.complete ? '(全部修了)' : ''}`,
    statText: learnedText,
  });
  const renderList = (): void => {
    const save = store.getState().save;
    list.replaceChildren(...allChapters().map((_, i) => chapterSection(store, i)));
    const items = chapterNavItems(save, allChapters());
    const sum = sumItems(items);
    nav.render(items, { text: learnedText(sum), label: `単元の修了 ${sum.got} / ${sum.total}` });
  };
  renderList();

  const coins = createCoinChip(store.getState().save.coins);
  const shop = h('button', { class: 'btn', type: 'button' }, 'ショップ');
  shop.addEventListener('click', () => gotoShop(store));
  const settings = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '設定' }, '⚙');
  let sheet: Sheet | null = null;
  settings.addEventListener('click', () => {
    sheet?.close();
    sheet = openDataSheet(screen, store);
  });
  const screen = h(
    'div',
    { class: 'screen learn-screen learn-list-screen' },
    h('header', { class: 'header' }, h('h1', { class: 'header-title' }, '回路パズル'), coins.el, shop, settings),
    homeTabs(store, 'learn'),
    // 目次と一覧(幅 900 px 以上は左右に、未満は目次のバーが上。T236)
    h('div', { class: 'stage-body' }, nav.el, list),
  );
  root.append(screen);

  // パズルの「学ぶ」からはその章の見出しを上に、単元から戻ったときはその単元の行を中ほどに(T236)。ホームのタブからは一番上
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
    coins.set(state.save.coins);
    renderList();
  });
  return () => {
    unsubscribe();
    sheet?.close();
    nav.destroy();
    screen.remove();
  };
}

export const mountLearn: MountScreen = (root, store) => {
  const id = store.getState().learn?.lessonId ?? null;
  return id === null ? mountList(root, store) : mountLesson(root, store, id);
};
