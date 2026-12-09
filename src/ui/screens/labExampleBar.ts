// 実験室の盤の上の「回路例: 面 30 …」の札と「↺ 元に戻す」(T243)。盤を空にする・設定を変える・ほかの回路を開くと、セーブの鍵が外れて消える。
import { labExampleBarText, resetLabExample } from '../../game/labExamples';
import { LAB_STAGE_ID } from '../../stages/lab';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { reenterStage, updateSave } from '../state';
import type { AppStore } from '../state';

export interface LabExampleBar {
  el: HTMLElement;
  destroy(): void;
}

export const RESET_MESSAGE = 'ボードを回路例の最初の形に戻します。今の変更は失われます。';

/** host は確かめのダイアログを重ねる画面(あとで作られるので関数)。 */
export function createLabExampleBar(store: AppStore, host: () => HTMLElement): LabExampleBar {
  const text = h('span', { class: 'lab-example-text' });
  const reset = h('button', { class: 'btn', type: 'button', 'data-action': 'lab-example-reset' }, '↺ 元に戻す');
  const el = h('div', { class: 'lab-example-bar', 'data-role': 'lab-example-bar', hidden: '' }, text, reset);
  const paint = (): void => {
    const s = store.getState();
    const board = s.play?.stageId === LAB_STAGE_ID ? s.play.history.present : s.save.lab?.board;
    const label = board ? labExampleBarText(s.save, board) : null;
    el.hidden = label === null;
    text.textContent = label ?? '';
    text.title = label ?? '';
  };
  reset.addEventListener('click', () => {
    const key = store.getState().save.lab?.example;
    if (key === undefined) return;
    void confirmDialog(host(), RESET_MESSAGE, '元に戻す').then((ok) => {
      if (!ok) return;
      updateSave(store, (s) => resetLabExample(s, key));
      reenterStage(store, LAB_STAGE_ID);
    });
  });
  paint();
  const unsubscribe = store.subscribe(paint);
  return { el, destroy: unsubscribe };
}
