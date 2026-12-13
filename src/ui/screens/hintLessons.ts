// ヒントのシートの「この面に効く単元」(T145)。単元の面には出さない。
import { chapterOf, lessonNo, lessonsForStage } from '../../learn/chapters';
import { isLearned } from '../../learn/progress';
import { isLessonStageId } from '../../learn/stages';
import { h } from '../dom';
import { gotoLearn } from '../state';
import type { AppStore } from '../state';

/** `beforeLeave` で盤面を保存してから、単元へ行く。関係する単元がなければ null。 */
export function hintLessons(store: AppStore, stageId: number, beforeLeave: () => void): HTMLElement | null {
  if (isLessonStageId(stageId)) return null;
  const lessons = lessonsForStage(stageId);
  if (lessons.length === 0) return null;
  const save = store.getState().save;
  return h(
    'div',
    { class: 'hint-lessons' },
    h('p', { class: 'hint-lessons-head' }, 'このステージに効く単元'),
    ...lessons.map((l) => {
      const learned = isLearned(save, l.id);
      const b = h(
        'button',
        { class: 'btn hint-lesson', type: 'button' },
        `${lessonNo(l.id)} ${l.title}`,
        chapterOf(l.id).applied ? h('span', { class: 'hint-lesson-tag' }, '応用') : null,
        learned ? h('span', { class: 'learn-check', 'aria-label': '修了' }, '✓') : null,
      );
      b.addEventListener('click', () => {
        beforeLeave();
        gotoLearn(store, l.id, undefined, stageId);
      });
      return b;
    }),
  );
}
