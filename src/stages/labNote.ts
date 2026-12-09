// 音響モードの発音時間と余韻(T271)。スイッチの時刻を「押す時刻・発音時間・余韻」で決める。純粋。
import type { BoardState } from '../board/model';
import { LAB_AUDIO_MAX_S } from './lab';
import type { LabSettings } from './lab';

export interface NoteTiming {
  /** 押す時刻(最初の切り替え)[s] */
  pressS: number;
  /** 発音時間(離す時刻 − 押す時刻)[s]。null は離さない */
  noteS: number | null;
  /** 余韻(観測時間 − 離す時刻)[s]。離さないときは 観測時間 − 押す時刻 */
  tailS: number;
}

/** 発音時間・余韻の選べる値 [s]。 */
export const LAB_NOTE_LENGTHS: readonly number[] = [0.1, 0.2, 0.3, 0.5, 1, 2];
export const LAB_TAIL_LENGTHS: readonly number[] = [0.1, 0.25, 0.5, 1];

const round9 = (x: number): number => Math.round(x * 1e9) / 1e9;

/**
 * 盤のスイッチの時刻を、押す時刻・発音時間・余韻で読む。
 * timing を持つ部品が 1 つ以上あり、どれも start 0・flips 1〜2 個・同じ時刻のときだけ値を返す(ほかは null)。
 */
export function noteTimingOf(board: BoardState, durationS: number): NoteTiming | null {
  const timed = board.parts.flatMap((p) => (p.timing ? [p.timing] : []));
  const first = timed[0];
  if (!first) return null;
  for (const t of timed) {
    if (t.start !== 0 || t.flips.length < 1 || t.flips.length > 2) return null;
    if (t.flips.length !== first.flips.length || t.flips.some((f, i) => f !== first.flips[i])) return null;
  }
  const pressS = first.flips[0];
  if (pressS === undefined) return null;
  const releaseS = first.flips[1];
  if (releaseS === undefined) return { pressS, noteS: null, tailS: round9(durationS - pressS) };
  return { pressS, noteS: round9(releaseS - pressS), tailS: round9(durationS - releaseS) };
}

/**
 * 発音時間(null は離さない)と余韻で、timing を持つ部品の flips と観測時間を決め直す。押す時刻は今のまま。
 * 観測時間 = (離す時刻 または 押す時刻) + 余韻。音響モードの上限を超えるなら何も変えず error。設定の dtS は外す。
 */
export function withNoteTiming(
  board: BoardState,
  settings: LabSettings,
  noteS: number | null,
  tailS: number,
): { board: BoardState; settings: LabSettings } | { error: string } {
  const press = noteTimingOf(board, settings.durationS)?.pressS ?? board.parts.find((p) => p.timing)?.timing?.flips[0];
  if (press === undefined) return { error: 'スイッチの時刻が決まっていません' };
  const releaseS = noteS === null ? null : round9(press + noteS);
  const durationS = round9((releaseS ?? press) + tailS);
  if (durationS > LAB_AUDIO_MAX_S) return { error: '観測時間が 4 秒を超えます' };
  const flips = releaseS === null ? [press] : [press, releaseS];
  const parts = board.parts.map((p) => (p.timing ? { ...p, timing: { start: p.timing.start, flips: [...flips] } } : p));
  const { dtS: _dtS, ...rest } = settings;
  return { board: { ...board, parts }, settings: { ...rest, durationS } };
}
