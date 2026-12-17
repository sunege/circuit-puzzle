// 実験室の設定のシート(T92・T93): 観測時間・盤の大きさを選ぶ。
import { saveLabBoard, saveLabSettings } from '../../game/progress';
import { DEFAULT_LAB_SETTINGS, LAB_AUDIO_DURATIONS, LAB_AUDIO_MAX_S, LAB_DURATIONS, LAB_SIZES, LAB_SOUND_SCALES, LAB_STAGE_ID, withCurrentValue } from '../../stages/lab';
import type { LabSettings } from '../../stages/lab';
import { resizeLabBoard } from '../../stages/labResize';
import { h } from '../dom';
import { formatDuration } from '../format';
import { decadeLayout } from '../labSettingsModel';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { reenterStage, saveBoardNow, updateSave } from '../state';
import type { AppStore } from '../state';
import { choiceRow } from './labMode';
import { noteHint, noteRows } from './labNoteRows';
import { noteTimingOf } from '../../stages/labNote';
import { cancelLabSettingsReopen, requestLabSettingsReopen } from './labSettingsReopen';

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

/** 設定のシートを開く。scrollTop は、作り直したあとに開き直すときの、シートの中のスクロール位置(T274)。 */
export function openLabSettings(host: HTMLElement, store: AppStore, scrollTop = 0): Sheet {
  const current = store.getState().save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const audio = current.mode === 'audio';
  let sheet: Sheet | null = null;
  /**
   * 設定を変えて作り直す前に、シートの開き直しを頼む(シートは古い画面の上にあるので、作り直すと消える。T274)。
   * 入らないなどで理由が返ったら頼みは取り消し、シートはそのまま開いておく。
   */
  const stay = (change: () => string | null | void): string | null => {
    requestLabSettingsReopen(sheet?.el.querySelector('.sheet')?.scrollTop ?? 0);
    const error = change() ?? null;
    if (error) cancelLabSettingsReopen();
    return error;
  };
  const message = h('p', { class: 'lab-error', role: 'alert' });
  const board = store.getState().play?.stageId === LAB_STAGE_ID ? store.getState().play?.history.present : undefined;
  const hasTiming = audio && board !== undefined && board.parts.some((p) => p.timing !== undefined);
  const note = hasTiming && board ? noteTimingOf(board, current.durationS) : null;
  const durations = withCurrentValue(audio ? LAB_AUDIO_DURATIONS : LAB_DURATIONS, current.durationS); // 一覧にない観測時間(回路例の 0.6 s など)も選ばれた項目に(T242)
  const decades = decadeLayout(durations); // 桁ごとに 1 行
  const durationRow = choiceRow(
    '観測時間',
    durations.map((d) => ({ value: d, label: formatDuration(d) })),
    (d) => current.durationS === d,
    (durationS) => {
      if (durationS === current.durationS) return;
      const { dtS: _dtS, ...rest } = current; // 観測時間を選び直すと、面の刻み(dtS)は外れて今の決め方に戻る
      stay(() => applyLabSettings(store, { ...rest, durationS }));
    },
    (d) => decades.starts.has(d),
  );
  const body = h(
    'div',
    { class: 'lab-source lab-settings', style: `--lab-cols: ${decades.columns}` },
    choiceRow<boolean>(
      'モード',
      [
        { value: false, label: '通常' },
        { value: true, label: '音響' },
      ],
      (on) => (current.mode === 'audio') === on,
      (on) => {
        if ((current.mode === 'audio') === on) return;
        const { mode: _mode, soundScaleV: _scale, ...rest } = current; // モードを変えると音量の基準は外れる(音響にしたときは自動)
        if (!on) return void stay(() => applyLabSettings(store, rest));
        if (rest.durationS <= LAB_AUDIO_MAX_S) return void stay(() => applyLabSettings(store, { ...rest, mode: 'audio' }));
        const { dtS: _dtS, ...noDt } = rest; // 音響の観測時間は 4 s まで。縮めたら面の刻みも外す
        stay(() => applyLabSettings(store, { ...noDt, durationS: LAB_AUDIO_MAX_S, mode: 'audio' }));
      },
    ),
    h('p', { class: 'lab-note' }, '音響: 音に使える細かさで計算し、「▶ 発音」で測定してすぐ鳴らします(観測時間は 4 秒まで)。グラフは包絡線で塗ります'),
    ...(note ? noteRows(store, current, note, message, stay) : [durationRow, ...(hasTiming ? [noteHint()] : [])]),
    ...(audio
      ? [
          choiceRow<number | null>(
            '音量の基準',
            [{ value: null, label: '自動' }, ...withCurrentValue(LAB_SOUND_SCALES, current.soundScaleV).map((v) => ({ value: v as number | null, label: `±${v} V` }))],
            (v) => (current.soundScaleV ?? null) === v,
            (v) => {
              if ((current.soundScaleV ?? null) === v) return;
              const { soundScaleV: _scale, ...rest } = current;
              stay(() => applyLabSettings(store, v === null ? rest : { ...rest, soundScaleV: v }));
            },
          ),
        ]
      : []),
    choiceRow(
      'ボードの大きさ',
      LAB_SIZES.map((z, i) => ({ value: z, label: `${['小', '中', '大'][i]} ${z.cols}×${z.rows}` })),
      (z) => current.cols === z.cols && current.rows === z.rows,
      (z) => {
        if (z.cols === current.cols && z.rows === current.rows) return;
        message.textContent = stay(() => applyLabResize(store, current, { ...current, cols: z.cols, rows: z.rows })) ?? '';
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
        const { noise: _noise, ...rest } = current;
        stay(() => applyLabSettings(store, on ? { ...rest, noise: true } : rest));
      },
    ),
    h('p', { class: 'lab-note' }, '抵抗が出す小さな雑音(熱雑音)を計算に入れます。µV ほどなので、オペアンプで大きくして FFT で見てください'),
    message,
  );
  const opened = openSheet(host, { title: '実験室の設定', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
  sheet = opened;
  const box = opened.el.querySelector('.sheet');
  if (box && scrollTop > 0) box.scrollTop = scrollTop; // 開き直したときは、閉じる前のスクロール位置へ
  return opened;
}
