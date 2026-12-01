// 「学ぶ」の画面(T142)。lessonId が null なら単元の一覧、あればその単元のカード。
import { allChapters, lessonNo } from '../../learn/chapters';
import { currentChapterId, isLearned, learnedCount } from '../../learn/progress';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import type { Sheet } from '../sheet';
import { gotoLearn, gotoShop } from '../state';
import type { AppStore, MountScreen } from '../state';
import { openDataSheet } from './dataSheet';
import { homeTabs } from './homeTabs';
import { chapterCountText } from './learnModel';
import { mountLesson } from './learnLesson';

function lessonRow(store: AppStore, chapterIdx: number, lessonIdx: number): HTMLElement {
  const lesson = allChapters()[chapterIdx].lessons[lessonIdx];
  const learned = isLearned(store.getState().save, lesson.id);
  const b = h(
    'button',
    { class: learned ? 'learn-lesson learned' : 'learn-lesson', type: 'button' },
    h('span', { class: 'learn-no' }, lessonNo(lesson.id)),
    h('span', { class: 'learn-lesson-text' }, h('span', { class: 'learn-lesson-title' }, lesson.title), h('span', { class: 'learn-lesson-lead' }, lesson.lead)),
    learned ? h('span', { class: 'learn-check', 'aria-label': '修了' }, '✓') : null,
  );
  b.addEventListener('click', () => gotoLearn(store, lesson.id));
  return b;
}

// 開いている章。アプリを開いている間だけ覚える(セーブには入れない)。
let openChapters: Set<number> | null = null;

function openSet(store: AppStore): Set<number> {
  if (!openChapters) openChapters = new Set([currentChapterId(allChapters(), store.getState().save)]);
  return openChapters;
}

/** 「学ぶ」の一覧へ来る前に、その章を開いておく(T153)。 */
export function openChapter(store: AppStore, id: number): void {
  openSet(store).add(id);
}

function chapterSection(store: AppStore, chapterIdx: number): HTMLElement {
  const chapter = allChapters()[chapterIdx];
  const count = learnedCount(store.getState().save, chapter);
  const done = count === chapter.lessons.length;
  const bodyId = `learn-chapter-body-${chapter.id}`;
  const open = openSet(store);
  const toggle = h(
    'button',
    { class: 'learn-chapter-toggle', type: 'button', 'aria-expanded': String(open.has(chapter.id)), 'aria-controls': bodyId },
    h('span', { class: 'learn-chapter-arrow', 'aria-hidden': 'true' }, open.has(chapter.id) ? '▾' : '▸'),
    h('span', { class: 'learn-chapter-title' }, `第 ${chapter.id} 章 ${chapter.title}${done ? ' ✓' : ''}`),
    h('span', { class: 'learn-chapter-count' }, chapterCountText(count, chapter.lessons)),
  );
  const body = h('div', { class: 'learn-chapter-body', id: bodyId }, ...chapter.lessons.map((_, i) => lessonRow(store, chapterIdx, i)));
  body.hidden = !open.has(chapter.id);
  toggle.addEventListener('click', () => {
    const next = !open.has(chapter.id);
    if (next) open.add(chapter.id);
    else open.delete(chapter.id);
    body.hidden = !next;
    toggle.setAttribute('aria-expanded', String(next));
    toggle.querySelector('.learn-chapter-arrow')!.textContent = next ? '▾' : '▸';
  });
  return h(
    'section',
    { class: 'learn-chapter', id: `learn-chapter-${chapter.id}` },
    h('h2', { class: 'learn-chapter-head' }, toggle),
    h('p', { class: 'learn-chapter-lead' }, chapter.lead),
    body,
  );
}

function mountList(root: HTMLElement, store: AppStore): () => void {
  const list = h('div', { class: 'learn-list' });
  const renderList = (): void => {
    list.replaceChildren(...allChapters().map((_, i) => chapterSection(store, i)));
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
    { class: 'screen learn-screen' },
    h('header', { class: 'header' }, h('h1', { class: 'header-title' }, '回路パズル'), coins.el, shop, settings),
    homeTabs(store, 'learn'),
    list,
  );
  root.append(screen);

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save === prev.save) return;
    coins.set(state.save.coins);
    renderList();
  });
  return () => {
    unsubscribe();
    sheet?.close();
    screen.remove();
  };
}

export const mountLearn: MountScreen = (root, store) => {
  const id = store.getState().learn?.lessonId ?? null;
  return id === null ? mountList(root, store) : mountLesson(root, store, id);
};
