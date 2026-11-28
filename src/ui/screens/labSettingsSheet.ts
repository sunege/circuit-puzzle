// 実験室の設定のシート(T92): 観測時間を選ぶ。盤の大きさの欄は T93 でここに足す。
import { saveLabSettings } from '../../game/progress';
import { DEFAULT_LAB_SETTINGS, LAB_DURATIONS, LAB_STAGE_ID } from '../../stages/lab';
import type { LabSettings } from '../../stages/lab';
import { h } from '../dom';
import { formatDuration } from '../format';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { gotoStage, gotoStageSelect, saveBoardNow, updateSave } from '../state';
import type { AppStore } from '../state';
import { choiceRow } from './labMode';

/**
 * 実験室の設定を変えて、今の盤面のまま入り直す(面が作り直され、再生の行・試しの線・前の測定は消える)。
 * 盤面は先に保存し、新しい盤の大きさに入らない物は gotoStage が捨てる。
 */
export function applyLabSettings(store: AppStore, settings: LabSettings): void {
  const play = store.getState().play;
  if (play?.stageId === LAB_STAGE_ID) saveBoardNow(store, LAB_STAGE_ID, play.history.present);
  updateSave(store, (save) => saveLabSettings(save, settings));
  gotoStageSelect(store); // 同じ画面のままでは作り直されないので、いったん離れる
  gotoStage(store, LAB_STAGE_ID);
}

export function openLabSettings(host: HTMLElement, store: AppStore): Sheet {
  const current = store.getState().save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  let sheet: Sheet | null = null;
  const body = h(
    'div',
    { class: 'lab-source' },
    choiceRow(
      '観測時間',
      LAB_DURATIONS.map((d) => ({ value: d, label: formatDuration(d) })),
      (d) => current.durationS === d,
      (durationS) => {
        if (durationS === current.durationS) return;
        sheet?.close();
        applyLabSettings(store, { ...current, durationS });
      },
    ),
    // 盤の大きさの欄は T93 でここに足す
  );
  sheet = openSheet(host, { title: '実験室の設定', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
  return sheet;
}
