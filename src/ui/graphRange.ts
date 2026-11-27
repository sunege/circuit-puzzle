// グラフの表示範囲(T35)。「全体」と「判定区間の拡大」(ripple の面だけ)の縦横の範囲を決める純粋な関数。
import type { BoardState } from '../board/model';
import type { StageDef } from '../stages/types';

/** グラフの見せ方。full = 0〜durationS の全体、judge = ripple の面の判定区間(fromS〜durationS)を拡大。 */
export type GraphZoom = 'full' | 'judge';

/** 判定区間の拡大で、縦の半幅にかける倍率(リップル上限などの全幅 × この値 = 半幅)。 */
export const JUDGE_ZOOM_SPAN = 0.75;

/** 拡大したときの目盛りの数の目安(全体より細かく取る)。 */
export const JUDGE_TICKS = 7;

/** 横軸の範囲(秒)。 */
export interface TimeWindow {
  t0: number;
  t1: number;
}

/** 判定区間を拡大できる面か(ripple の面だけ)。 */
export function canZoomJudge(stage: StageDef): boolean {
  return stage.judge.type === 'ripple';
}

/** 見せ方に応じた横軸の範囲。judge でも ripple でない面は全体。 */
export function timeWindow(stage: StageDef, zoom: GraphZoom): TimeWindow {
  if (zoom === 'judge' && stage.judge.type === 'ripple') {
    return { t0: Math.min(stage.judge.fromS, stage.durationS), t1: stage.durationS };
  }
  return { t0: 0, t1: stage.durationS };
}

export interface JudgeYRangeInput {
  /** 目標の平均(判定区間)。 */
  average: number;
  /** リップルの上限(全幅)。 */
  rippleMaxV: number;
  /** 平均の許容(相対)。帯は 平均 ± tolerance × |平均|。 */
  tolerance: number;
  /** 測定したリップル(全幅)。測定前は null。 */
  ripple: number | null;
  /** 判定区間の中で必ず入れたい値(目標・出力)。 */
  values: ArrayLike<number>[];
}

/**
 * 判定区間を拡大したときの縦の範囲。
 * 目標の平均 ± max(リップル上限, 測定したリップル, 帯の幅) × 0.75 を基本にし、目標・出力の値がはみ出すなら広げる。
 */
export function judgeYRange(input: JudgeYRangeInput): { lo: number; hi: number } {
  const { average, rippleMaxV, tolerance, ripple, values } = input;
  const bandWidth = 2 * tolerance * Math.abs(average);
  const half = Math.max(rippleMaxV, ripple ?? 0, bandWidth) * JUDGE_ZOOM_SPAN || 1;
  let lo = average - half;
  let hi = average + half;
  let vlo = Infinity;
  let vhi = -Infinity;
  for (const series of values) {
    for (let i = 0; i < series.length; i++) {
      const v = series[i];
      if (!Number.isFinite(v)) continue;
      if (v < vlo) vlo = v;
      if (v > vhi) vhi = v;
    }
  }
  // はみ出す値があれば、少し余白を付けて広げる
  const pad = (hi - lo) * 0.06;
  if (vlo < lo) lo = vlo - pad;
  if (vhi > hi) hi = vhi + pad;
  return { lo, hi };
}

/** 等間隔の点列(t0〜t1 を n 点)。 */
export interface Series {
  t0: number;
  t1: number;
  values: ArrayLike<number>;
}

/** 0〜durationS を等間隔に取った点列から、t0 以降の点だけを取り出す。 */
export function clipSeries(samples: Float64Array, durationS: number, t0: number): Series {
  const n = samples.length;
  if (n < 2 || t0 <= 0) return { t0: 0, t1: durationS, values: samples };
  const step = durationS / (n - 1);
  const from = Math.min(n - 1, Math.max(0, Math.ceil(t0 / step - 1e-9)));
  return { t0: from * step, t1: durationS, values: samples.subarray(from) };
}

/** 時刻の並び times と値 values から、t0〜t1 を n 点で取り出す(各点は最も近い時刻の値)。 */
export function sampleWindow(times: ArrayLike<number>, values: ArrayLike<number>, t0: number, t1: number, n: number): Float64Array {
  const out = new Float64Array(n);
  const last = Math.min(times.length, values.length) - 1;
  if (last < 0) return out;
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? t0 + ((t1 - t0) * i) / (n - 1) : t0;
    while (j < last && times[j + 1] <= t) j++;
    const k = j < last && Math.abs(times[j + 1] - t) < Math.abs(t - times[j]) ? j + 1 : j;
    out[i] = values[k];
  }
  return out;
}

/** 縦軸を切るときの、基準の範囲の外に広げる量(基準の幅に対する倍率。T49)。 */
export const CLIP_SPAN = 2;

/** 出力を入れた縦の範囲。overMax / underMin は、切った側の出力の最大・最小(切っていなければ null)。 */
export interface FitRange {
  lo: number;
  hi: number;
  overMax: number | null;
  underMin: number | null;
}

/**
 * 基準の範囲(目標・帯・0 を含む lo〜hi)に出力 values を入れた縦の範囲を決める(T49)。
 * 出力が基準の範囲の外へ、基準の幅の CLIP_SPAN 倍を超えてはみ出す側は、軸を「基準 ± 幅 × CLIP_SPAN」で切り、
 * その側の出力の最大(上)・最小(下)を返す。はみ出しが小さい側は出力まで広げる。
 */
export function fitOutputRange(base: { lo: number; hi: number }, values: ArrayLike<number>[]): FitRange {
  const width = base.hi - base.lo;
  let vlo = Infinity;
  let vhi = -Infinity;
  for (const series of values) {
    for (let i = 0; i < series.length; i++) {
      const v = series[i];
      if (!Number.isFinite(v)) continue;
      if (v < vlo) vlo = v;
      if (v > vhi) vhi = v;
    }
  }
  let { lo, hi } = base;
  let overMax: number | null = null;
  let underMin: number | null = null;
  if (vhi > hi) {
    if (width > 0 && vhi > hi + CLIP_SPAN * width) {
      overMax = vhi;
      hi += CLIP_SPAN * width;
    } else hi = vhi;
  }
  if (vlo < lo) {
    if (width > 0 && vlo < lo - CLIP_SPAN * width) {
      underMin = vlo;
      lo -= CLIP_SPAN * width;
    } else lo = vlo;
  }
  return { lo, hi, overMax, underMin };
}

/**
 * 実験室(T72)の縦軸の基準の範囲 [V]。信号源の振れ(振幅 + オフセット)と電池 9 V が収まる。
 * 盤面に固定の信号源(id `v1`)がなければ振幅 5 V とする。
 */
export function labBaseRange(board: BoardState): { lo: number; hi: number } {
  const params = board.parts.find((p) => p.id === 'v1')?.params;
  const swing = params ? Math.abs(params.amplitude) + Math.abs(params.offset ?? 0) : 5;
  return { lo: -swing, hi: Math.max(swing, 9) };
}
