import type { Evaluation } from '../stages/evaluate';

/**
 * どの測定を「あなたの出力」(実線)・「直前の出力」(薄い線)に出すか(T226)。
 * - legacy(実験室・単元の測定点つきの凡例): 今までどおり measured だけ。trace が ghost なら薄く描く(直前の出力は持たない)。
 * - 測った直後(trace が ghost 以外): あなたの出力 = 今回の測定、直前の出力 = 前回の測定(なければ出さない)。
 * - 盤を変えたあと(trace が ghost): あなたの出力は出さず、今回の測定を直前の出力として出す。
 */
export function splitOutputs(o: { legacy: boolean; trace: 'solid' | 'ghost' | 'reserve'; measured: Evaluation | null; previous?: Evaluation | null }): { main: Evaluation | null; prev: Evaluation | null } {
  if (o.legacy) return { main: o.measured, prev: null };
  if (o.trace === 'ghost') return { main: null, prev: o.measured };
  return { main: o.measured, prev: o.measured ? (o.previous ?? null) : null };
}
