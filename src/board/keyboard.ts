import type { SourceParams } from '../sim/types';

/** 鍵盤(T283)の音の振れ幅 [V]。固定 */
export const KEYBOARD_AMPLITUDE = 5;
/** 測定(▶ 出力・▶ 発音)で「測定で押す音」を押している長さ(観測時間に対する割合) */
export const KEY_HOLD_RATIO = 0.6;
/** 鍵盤を置いたときの既定(のこぎり波・A4 = 440 Hz) */
export const DEFAULT_KEYBOARD_PARAMS: SourceParams = { wave: 'saw', amplitude: KEYBOARD_AMPLITUDE, hz: 440 };

const WHITE_JA = ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ'] as const;
const WHITE_EN = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;

/** 平均律の高さ [Hz]。A4(MIDI 69)= 440 Hz */
export const midiHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export interface KeyNote {
  /** 「ラ A4」 */
  name: string;
  hz: number;
}

/** 「測定で押す音」に選べる白鍵(C3〜C6)。低い順 */
export const KEY_NOTES: readonly KeyNote[] = Array.from({ length: 22 }, (_, i) => {
  const oct = 3 + Math.floor(i / 7);
  const k = i % 7;
  return { name: `${WHITE_JA[k]} ${WHITE_EN[k]}${oct}`, hz: midiHz(12 * (oct + 1) + WHITE_SEMITONES[k]) };
});

/** 高さ hz に当たる白鍵(0.1 % 以内)。なければ null */
export const keyNoteOf = (hz: number): KeyNote | null => KEY_NOTES.find((n) => Math.abs(n.hz - hz) <= n.hz * 1e-3) ?? null;
