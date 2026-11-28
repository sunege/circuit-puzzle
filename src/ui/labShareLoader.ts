// 起動時と hashchange で `#lab=` / `#stage=` を読み、実験室をその回路で、または自作の問題をその問題で開く(T96・T110)。
import { addCustomStage } from '../game/customStages';
import { importLabFile } from '../game/labFile';
import { decodeShareHash, shareHashOf } from '../game/shareHash';
import type { ShareHash } from '../game/shareHash';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE_ID, labInitialBoard } from '../stages/lab';
import { playCustomStage } from './customPlay';
import { gotoStage, gotoStageSelect, setNotice, updateSave } from './state';
import type { AppStore } from './state';

async function openFromHash(store: AppStore, share: ShareHash): Promise<void> {
  const r = await decodeShareHash(share);
  if ('error' in r) {
    gotoStageSelect(store);
    setNotice(store, `URL の${share.kind === 'lab' ? '回路' : '問題'}を開けません: ${r.error}`);
    return;
  }
  if (r.kind === 'stage') {
    // 進み具合・授業モードに関係なく開ける。同じ問題はもう一度足さない
    const added = addCustomStage(store.getState().save, r.file.stage, Date.now());
    updateSave(store, () => added.save);
    gotoStageSelect(store);
    setNotice(store, null);
    playCustomStage(store, added.key);
    return;
  }
  const { play, save } = store.getState();
  const settings = save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const board = play?.stageId === LAB_STAGE_ID ? play.history.present : save.lab?.board ?? labInitialBoard(settings);
  // 実験室が開いていなくても開ける(この 1 回は canPlayLab を見ない)
  updateSave(store, (s) => importLabFile(s, r.file, { settings, board }, Date.now()));
  gotoStageSelect(store);
  gotoStage(store, LAB_STAGE_ID);
  setNotice(store, null);
}

/** `#lab=` / `#stage=` を見て開き、URL から消す。見ていくので戻り値で後片付け。 */
export function watchLabShare(store: AppStore, win: Window = window): () => void {
  const check = (): void => {
    const share = shareHashOf(win.location.hash);
    if (share === null) return;
    win.history.replaceState(null, '', win.location.pathname + win.location.search);
    void openFromHash(store, share);
  };
  check();
  win.addEventListener('hashchange', check);
  return () => win.removeEventListener('hashchange', check);
}
