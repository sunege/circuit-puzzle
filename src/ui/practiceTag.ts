import { h } from './dom';

/** 「練習」の小さな札(`StageDef.practice` の面。一覧のカードと play のヘッダー。T73)。 */
export function practiceTag(): HTMLElement {
  return h('span', { class: 'practice-tag' }, '練習');
}
