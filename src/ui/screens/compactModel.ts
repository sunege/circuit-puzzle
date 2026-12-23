// 狭い画面のグラフの大小(大きいグラフか、編集中の帯か)を決める(純粋。T374)。

/**
 * 大小に関わる出来事。
 * - open: 全画面(大きくする)
 * - toggle: ▴ / ▾
 * - close: 再生の行の ✕
 * - edit: 盤の編集(履歴が動いた)
 * - tray: トレイに触れた
 */
export type GraphSizeEvent = 'open' | 'toggle' | 'close' | 'edit' | 'tray';

/** 次に大きいグラフなら true、帯なら false。全画面(実験室)の間は帯に戻さない(やめるボタンが隠れるため)。 */
export function nextGraphBig(big: boolean, event: GraphSizeEvent, full = false): boolean {
  if (full || event === 'open') return true;
  return event === 'toggle' ? !big : false;
}

/** 編集中のグラフの帯の高さ [px](compact.css の --band-h と同じ)。 */
export const BAND_PX = 64;
/** 再生の行が盤の下に取る高さ [px](44 px の行 + すき間。compact.css の --row-h と同じ)。 */
export const PLAY_ROW_PX = 48;
/** 論理の面のタイミングチャート(段が多いので中で縦にスクロールする)に足す高さ [px]。 */
const LOGIC_EXTRA_PX = 84;

/**
 * 再生の間のグラフの高さ。隠したトレイの場所から再生の行の分を引いて帯に足すので、盤の大きさは編集中と変わらない。
 * 論理の面は編集中に帯がないので、チャートが読めるだけ盤から借りる。
 */
export function playGraphPx(trayH: number, logic: boolean): number {
  return Math.max(BAND_PX, (logic ? LOGIC_EXTRA_PX : BAND_PX) + trayH - PLAY_ROW_PX);
}

/** 帯に見せる枠の内側の余白 [px](線の太さと端の点が切れないように)。 */
const BAND_PAD_PX = 3;

/**
 * 帯(高さ bandH)に、グラフの枠の中だけがちょうど見えるような svg の高さと、上へずらす量。
 * frameTop・frameBottom は高さ svgH で描いたときの枠の上端・下端(枠の外の余白は高さによらない)。
 */
export function bandGraphSize(bandH: number, svgH: number, frameTop: number, frameBottom: number): { height: number; shift: number } {
  const outside = frameTop + (svgH - frameBottom);
  return { height: Math.round(bandH - 2 * BAND_PAD_PX + outside), shift: Math.round(frameTop - BAND_PAD_PX) };
}
