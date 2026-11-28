// 起動時と hashchange で `#lab=` を読み、実験室をその回路で開く(T96)。
import { importLabFile } from '../game/labFile';
import { decodeLabShare, labHashOf } from '../game/labShare';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE_ID, labInitialBoard } from '../stages/lab';
import { gotoStage, gotoStageSelect, setNotice, updateSave } from './state';
import type { AppStore } from './state';

async function openFromHash(store: AppStore, encoded: string): Promise<void> {
  const r = await decodeLabShare(encoded);
  if ('error' in r) {
    gotoStageSelect(store);
    setNotice(store, `URL の回路を開けません: ${r.error}`);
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

/** `#lab=` を見て開き、URL から消す。見ていくので戻り値で後片付け。 */
export function watchLabShare(store: AppStore, win: Window = window): () => void {
  const check = (): void => {
    const encoded = labHashOf(win.location.hash);
    if (encoded === null) return;
    win.history.replaceState(null, '', win.location.pathname + win.location.search);
    void openFromHash(store, encoded);
  };
  check();
  win.addEventListener('hashchange', check);
  return () => win.removeEventListener('hashchange', check);
}
