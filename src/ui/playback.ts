// 「出力」の再生の計算(T83)。DOM には触れない純粋な部分。
import { formatTime } from './format';

/** 再生の速さの候補(押すたびに順に回る)。 */
export const PLAY_SPEEDS = [0.5, 1, 2] as const;
export type PlaySpeed = (typeof PLAY_SPEEDS)[number];
export const DEFAULT_PLAY_SPEED: PlaySpeed = 1;
/** ×1 で流すときの最短の長さ [s](観測時間が短い面もこれだけかけて流す)。 */
export const PLAY_MIN_S = 2;

/**
 * 再生の段階。first = 「出力」直後の 1 回目(グラフの線を左から描いていく演出。編集を止める)、
 * playing = 再生中、paused = 一時停止、ended = 最後の時刻で止まっている。
 */
export type PlayPhase = 'first' | 'playing' | 'paused' | 'ended';

/** 再生の時刻の知らせ(後続の電位の色・電流の札が使う)。再生の行を出していない間は null。 */
export interface PlaybackView {
  phase: PlayPhase;
  /** 観測時間の中の時刻 [s](0〜durationS) */
  t: number;
}

/** 観測時間 durationS [s] を速さ speed で流すときの、画面の上の長さ [s]。 */
export function playLengthS(durationS: number, speed: number): number {
  return Math.max(durationS, PLAY_MIN_S) / speed;
}

/** 時刻 t から dtMs [ms] だけ進めた時刻(durationS で止まる)。 */
export function advance(t: number, dtMs: number, durationS: number, speed: number): number {
  return Math.min(durationS, t + (durationS * (dtMs / 1000)) / playLengthS(durationS, speed));
}

/** シークバー・キーで動かす 1 段の幅(big なら大きく)。 */
export function stepSize(durationS: number, big = false): number {
  return durationS / (big ? 20 : 200);
}

/** 時刻を 0〜durationS に収める(数でないなら 0)。 */
export function seekClamp(t: number, durationS: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.min(durationS, Math.max(0, t));
}

/** 速さのボタンを押したときの次の速さ(×0.5 → ×1 → ×2 → ×0.5)。 */
export function nextSpeed(speed: number): PlaySpeed {
  const i = PLAY_SPEEDS.findIndex((v) => v === speed);
  return PLAY_SPEEDS[(i + 1) % PLAY_SPEEDS.length];
}

/** 速さの表示(「×0.5」「×1」「×2」)。 */
export function speedLabel(speed: number): string {
  return `×${speed}`;
}

/** 時刻の札(「2.31 s」。観測時間が 1 秒未満の実験室は ms「25 ms」。T92)。 */
export function formatPlayTime(t: number, durationS: number, lab = false): string {
  return formatTime(t, durationS, lab);
}

/**
 * グラフの画面の x を時刻に直す(T84)。xAt は時刻 → x(`GraphGeometry.xAt`。線形)。
 * 描画の枠の外は 0〜durationS に丸める。xAt が潰れていれば 0。
 */
export function xToTime(x: number, xAt: (t: number) => number, durationS: number): number {
  const xa = xAt(0);
  const xb = xAt(durationS);
  if (!Number.isFinite(x) || Math.abs(xb - xa) < 1e-9) return 0;
  return seekClamp((durationS * (x - xa)) / (xb - xa), durationS);
}
