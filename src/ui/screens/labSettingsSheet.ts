// 実験室の設定のシート(T92・T93): 観測時間・盤の大きさを選ぶ。
import { saveLabBoard, saveLabSettings } from '../../game/progress';
import { DEFAULT_LAB_SETTINGS, LAB_DURATIONS, LAB_SIZES, LAB_STAGE_ID, withCurrentValue } from '../../stages/lab';
import type { LabSettings } from '../../stages/lab';
import { resizeLabBoard } from '../../stages/labResize';
import { h } from '../dom';
import { formatDuration } from '../format';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { reenterStage, saveBoardNow, updateSave } from '../state';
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
  reenterStage(store, LAB_STAGE_ID); // 同じ画面のままでは作り直されないので、いったん離れる
}

/**
 * 盤の大きさを変える(T93)。下端をそろえて盤面をずらし、保存して入り直す(履歴は初期化。元に戻すで古い大きさには戻らない)。
 * 入らない物があれば何も変えず、理由を返す。
 */
export function applyLabResize(store: AppStore, current: LabSettings, to: LabSettings): string | null {
  const play = store.getState().play;
  if (play?.stageId !== LAB_STAGE_ID) return null;
  const r = resizeLabBoard(play.history.present, current, to);
  if ('error' in r) return r.error;
  updateSave(store, (save) => saveLabSettings(saveLabBoard(save, r.board), to));
  reenterStage(store, LAB_STAGE_ID);
  return null;
}

export function openLabSettings(host: HTMLElement, store: AppStore): Sheet {
  const current = store.getState().save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  let sheet: Sheet | null = null;
  const message = h('p', { class: 'lab-error', role: 'alert' });
  const body = h(
    'div',
    { class: 'lab-source' },
    choiceRow(
      '観測時間',
      withCurrentValue(LAB_DURATIONS, current.durationS).map((d) => ({ value: d, label: formatDuration(d) })), // 一覧にない観測時間(回路例の 0.6 s など)も選ばれた項目に(T242)
      (d) => current.durationS === d,
      (durationS) => {
        if (durationS === current.durationS) return;
        sheet?.close();
        const { dtS: _dtS, ...rest } = current; // 観測時間を選び直すと、面の刻み(dtS)は外れて今の決め方に戻る
        applyLabSettings(store, { ...rest, durationS });
      },
    ),
    choiceRow(
      '盤の大きさ',
      LAB_SIZES.map((z, i) => ({ value: z, label: `${['小', '中', '大'][i]} ${z.cols}×${z.rows}` })),
      (z) => current.cols === z.cols && current.rows === z.rows,
      (z) => {
        if (z.cols === current.cols && z.rows === current.rows) return;
        const error = applyLabResize(store, current, { ...current, cols: z.cols, rows: z.rows });
        message.textContent = error ?? '';
        if (!error) sheet?.close();
      },
    ),
    choiceRow<boolean>(
      '熱雑音',
      [
        { value: false, label: 'なし' },
        { value: true, label: 'あり' },
      ],
      (on) => (current.noise === true) === on,
      (on) => {
        if ((current.noise === true) === on) return;
        sheet?.close();
        const { noise: _noise, ...rest } = current;
        applyLabSettings(store, on ? { ...rest, noise: true } : rest);
      },
    ),
    h('p', { class: 'lab-note' }, '抵抗が出す小さな雑音(熱雑音)を計算に入れます。µV ほどなので、オペアンプで大きくして FFT で見てください'),
    message,
  );
  sheet = openSheet(host, { title: '実験室の設定', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
  return sheet;
}
