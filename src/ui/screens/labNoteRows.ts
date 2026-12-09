// 実験室の設定のシートの、音響モードの発音時間・余韻の行(T271)。
import { saveLabBoard, saveLabSettings } from '../../game/progress';
import { LAB_STAGE_ID, withCurrentValue } from '../../stages/lab';
import type { LabSettings } from '../../stages/lab';
import { LAB_NOTE_LENGTHS, LAB_TAIL_LENGTHS, withNoteTiming } from '../../stages/labNote';
import type { NoteTiming } from '../../stages/labNote';
import { h } from '../dom';
import { formatDuration } from '../format';
import { reenterStage, updateSave } from '../state';
import type { AppStore } from '../state';
import { choiceRow } from './labMode';

/** 発音時間・余韻を選んで、盤と設定を一緒に保存して入り直す(履歴は初期化)。入らなければ理由を返す。 */
export function applyLabNote(store: AppStore, current: LabSettings, noteS: number | null, tailS: number): string | null {
  const play = store.getState().play;
  if (play?.stageId !== LAB_STAGE_ID) return null;
  const r = withNoteTiming(play.history.present, current, noteS, tailS);
  if ('error' in r) return r.error;
  updateSave(store, (save) => saveLabSettings(saveLabBoard(save, r.board), r.settings));
  reenterStage(store, LAB_STAGE_ID);
  return null;
}

/**
 * 音響モードで、時刻のスイッチが「押す・離す」の形のとき、観測時間の代わりに出す行。
 * stay は、作り直す前にシートの開き直しを頼み、入らなければ取り消して理由を返す(T274)。
 */
export function noteRows(store: AppStore, current: LabSettings, note: NoteTiming, message: HTMLElement, stay: (change: () => string | null) => string | null): HTMLElement[] {
  const { pressS, noteS, tailS } = note;
  const sentence =
    noteS === null
      ? `観測時間 ${formatDuration(current.durationS)}(押すまで ${formatDuration(pressS)} + 押したあと ${formatDuration(tailS)})`
      : `観測時間 ${formatDuration(current.durationS)}(押すまで ${formatDuration(pressS)} + 発音時間 ${formatDuration(noteS)} + 余韻 ${formatDuration(tailS)})`;
  const pick = (nextNote: number | null, nextTail: number): void => {
    message.textContent = stay(() => applyLabNote(store, current, nextNote, nextTail)) ?? '';
  };
  return [
    h('p', { class: 'lab-note', 'data-role': 'note-sentence' }, sentence),
    choiceRow<number | null>(
      '発音時間',
      [...withCurrentValue(LAB_NOTE_LENGTHS, noteS ?? undefined).map((v) => ({ value: v as number | null, label: formatDuration(v) })), { value: null, label: '離さない' }],
      (v) => noteS === v,
      (v) => {
        if (noteS !== v) pick(v, tailS);
      },
    ),
    choiceRow(
      noteS === null ? '押したあと' : '余韻',
      withCurrentValue(LAB_TAIL_LENGTHS, tailS).map((v) => ({ value: v, label: formatDuration(v) })),
      (v) => tailS === v,
      (v) => {
        if (tailS !== v) pick(noteS, v);
      },
    ),
  ];
}

/** 時刻のスイッチはあるが、形が合わず発音時間・余韻にできないときの説明。 */
export const noteHint = (): HTMLElement => h('p', { class: 'lab-note' }, 'スイッチの時刻は、スイッチを選んで ⏱ タイミング で決めます');
