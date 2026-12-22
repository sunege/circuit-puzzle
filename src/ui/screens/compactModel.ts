// 狭い画面のグラフの大小(大きいグラフか、編集中の帯か)を決める(純粋。T374)。

/**
 * 大小に関わる出来事。
 * - open: 「出力」・全画面(大きくする)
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
