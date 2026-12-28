// グラフの左の縦軸の範囲を決める(graph.ts から分けた)。判定区間の拡大 > 電圧の拡大(実験室・パズル。T126・T256) > 自動。
import { niceTicks } from './graphAxis';
import { JUDGE_TICKS, judgeYRange } from './graphRange';
import type { JudgeYRangeInput } from './graphRange';
import { VOLT_GRID, voltRange } from './labView';
import { gridRange } from './scopeScale';
import type { LabGraphView } from './labView';
import type { AutoRange } from './graphAxes';

export interface LeftRangeInput {
  /** 判定区間を拡大しているときの入力(ripple の面)。null なら使わない。 */
  judge: JudgeYRangeInput | null;
  /** 電圧を拡大している表示の状態(volt が null なら使わない)。電圧の軸でなければ undefined。 */
  view: LabGraphView | undefined;
  /** 見えている出力・試しの値(内部値)。 */
  shown: ArrayLike<number>[];
  /** 表示の単位への倍率(V → mV など)。 */
  k: number;
  /** 拡大中にはみ出す値を端の札で示すか(実験室だけ。パズルは軸を切らず、線を枠で切る)。 */
  clipMarks: boolean;
  /** 自動の範囲(目標・帯・出力が収まり、0 を含む。出力が大きく外れるときは軸を切る)。 */
  auto(): AutoRange;
  /** オシロの「CH ごと」の線がある(T386): 自動の範囲を 8 目盛りの格子にする。right は右の mA の軸(0 をそろえる相手)。 */
  grid?: { right: AutoRange | null } | null;
}

/** 自動の範囲 a を 8 目盛り(1-2-5)に広げる。右の軸の 0 をそろえられるように、要るときは 0 V を枠の端に置かない。 */
function eightGrid(a: AutoRange, right: AutoRange | null): AutoRange {
  let g = gridRange(a.lo, a.hi);
  if (right && right.lo < 0 && g.lo > -g.div / 2) g = gridRange(a.lo - g.div, a.hi);
  else if (right && right.hi > 0 && g.hi < g.div / 2) g = gridRange(a.lo, a.hi + g.div);
  const ticks = Array.from({ length: VOLT_GRID + 1 }, (_, i) => g.lo + i * g.div);
  const over = a.clip.over !== null && a.clip.over > g.hi ? a.clip.over : null;
  const under = a.clip.under !== null && a.clip.under < g.lo ? a.clip.under : null;
  return { lo: g.lo, hi: g.hi, ticks, clip: { over, under } };
}

export function leftRange(o: LeftRangeInput): AutoRange {
  const { k } = o;
  if (o.judge) {
    // 判定区間の拡大: 平均のまわりに絞る(0 は含めない)
    const r = judgeYRange(o.judge);
    return { lo: r.lo * k, hi: r.hi * k, ticks: niceTicks(r.lo * k, r.hi * k, JUDGE_TICKS), clip: { over: null, under: null } };
  }
  if (o.view?.volt) {
    // 電圧の拡大(T126): 見えている値の中ほどのまわりに 8 目盛り(T256 で上下に動かせる)
    const r = voltRange(o.view, o.shown, { lo: 0, hi: 1 });
    const lo = r.lo * k;
    const hi = r.hi * k;
    const ticks = Array.from({ length: VOLT_GRID + 1 }, (_, i) => lo + ((hi - lo) * i) / VOLT_GRID);
    if (!o.clipMarks) return { lo, hi, ticks, clip: { over: null, under: null } };
    const ext = o.shown.flatMap((v) => Array.from(v)).filter(Number.isFinite);
    const vmax = Math.max(...ext) * k;
    const vmin = Math.min(...ext) * k;
    return { lo, hi, ticks, clip: { over: ext.length > 0 && vmax > hi ? vmax : null, under: ext.length > 0 && vmin < lo ? vmin : null } };
  }
  return o.grid ? eightGrid(o.auto(), o.grid.right) : o.auto();
}
