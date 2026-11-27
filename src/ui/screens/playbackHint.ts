import type { PlaybackView } from '../playback';
import type { BoardBanner } from './boardBanner';

// 再生の行の初めての案内(T84)。アプリを開いている間に 1 度だけ(localStorage は使わない)。

const HINT_TEXT = '▶ で再生、グラフをなぞると時刻を動かせます';
const HINT_MS = 5000;
let shown = false;

/** 再生の行が初めて出たとき 1 度だけ、盤の上のバナーに案内を出す。 */
export function announcePlayback(view: PlaybackView | null, banner: BoardBanner): void {
  if (shown || view === null || view.phase === 'first') return; // 1 回目の再生の間は出さない(結果シートと重なるので ended 以降)
  shown = true;
  banner.toast(HINT_TEXT, HINT_MS);
}
