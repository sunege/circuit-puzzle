// クリアした面のヘッダーの「次へ ›」。結果シートを「続ける」で閉じたあとも、たたんだ間も、盤を編集している間も次の面へ進める。
import type { SaveData } from '../../game/progress';
import { isCleared, nextPlayableId } from '../../game/progress';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { gotoStage } from '../state';
import type { AppStore } from '../state';

/** 「次へ」の行き先(結果シートの「次のステージへ」と同じ面)。出さないとき(未クリア・最後の面・次がまだ遊べない・実験室・単元・自作・試し)は null。 */
export function nextStageTarget(save: SaveData, stage: Pick<StageDef, 'id' | 'lab' | 'lesson' | 'custom'>): number | null {
  if (stage.lab || stage.lesson || stage.custom || stage.id === CUSTOM_PREVIEW_ID) return null;
  return isCleared(save, stage.id) ? nextPlayableId(save, stage.id) : null;
}

export interface NextStageButton {
  el: HTMLButtonElement;
  /** セーブが変わったとき(クリアしたときなど)に出し隠しを合わせる。 */
  sync(): void;
}

export function createNextStageButton(stage: StageDef, store: AppStore): NextStageButton {
  const el = h('button', { class: 'btn btn-primary next-stage', type: 'button', 'data-action': 'next-stage', 'aria-label': '次のステージへ', title: '次のステージへ' }, '次へ ›');
  const target = (): number | null => nextStageTarget(store.getState().save, stage);
  const sync = (): void => {
    el.hidden = target() === null;
  };
  // 今の盤は画面を離れるときに保存される(boardSaver.ts)
  el.addEventListener('click', () => {
    const id = target();
    if (id !== null) gotoStage(store, id);
  });
  sync();
  return { el, sync };
}
