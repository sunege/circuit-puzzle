// グラフの縦軸の単位と、目標・帯・出力から決める縦の範囲(graph.ts から分けた純粋な関数。T155)。
// 電圧と電流を両方測る面(単元の面 805・809・812)は、電圧を左の軸(V)、電流を右の軸(mA)で描く。
import type { StageDef } from '../stages/types';
import { niceTicks } from './graphAxis';
import { fitOutputRange } from './graphRange';

/** 縦軸の単位。電流プローブ(面 3)は mA、電圧は V。 */
export interface Unit {
  scale: number; // 内部値(V か A)にかけて表示値にする
  label: string;
}

const VOLT: Unit = { scale: 1, label: 'V' };
const MILLIAMP: Unit = { scale: 1000, label: 'mA' };

/** 測定点の種類。 */
export type ProbeKind = 'voltage' | 'current';

/** 面の測定点の種類の並び(パズルの面・単元の面)。 */
export const kindsOf = (stage: StageDef): ProbeKind[] => stage.probes.map((p) => p.kind);

/** 種類が 1 つの面の縦軸の単位(最初のプローブの種類で決める)。 */
export function unitOf(stage: StageDef): Unit {
  return unitOfKinds(kindsOf(stage));
}

const unitOfKinds = (kinds: readonly ProbeKind[]): Unit => (kinds[0] === 'current' ? MILLIAMP : VOLT);

/** 縦軸の左右。 */
export type AxisSide = 'left' | 'right';

/**
 * 電圧と電流の測定点を両方持つか(右の mA の軸を出す)。
 * 種類は面の stage.probes(kindsOf)か、実験室なら測った評価の並び(T184)から渡す。
 */
export function isMixedUnits(kinds: readonly ProbeKind[]): boolean {
  return kinds.includes('current') && kinds.includes('voltage');
}

/** 測定点ごとの軸。混ぜたときは電流が右、それ以外はすべて左。 */
export function probeAxes(kinds: readonly ProbeKind[]): AxisSide[] {
  const mixed = isMixedUnits(kinds);
  return kinds.map((k) => (mixed && k === 'current' ? 'right' : 'left'));
}

/** 軸の単位。混ぜたときは左が V・右が mA、それ以外の左は最初の測定点の種類で決める。 */
export function axisUnit(kinds: readonly ProbeKind[], side: AxisSide): Unit {
  if (side === 'right') return MILLIAMP;
  return isMixedUnits(kinds) ? VOLT : unitOfKinds(kinds);
}

export interface AutoRangeInput {
  /** 内部値 → 表示値の倍率(Unit.scale)。 */
  k: number;
  /** 目標の点列と、帯の半幅(内部値)。帯は bandFrom 番目以降の点だけ。 */
  targets: readonly ArrayLike<number>[];
  halves: readonly number[];
  bandFrom: number;
  /** 目標の代わりの基準の範囲(内部値。実験室)。あれば targets は使わない。 */
  base: { lo: number; hi: number } | null;
  /** ripple の面の「平均 ± 半幅」(内部値)。 */
  ripple: { average: number; half: number } | null;
  /** 出力・試しの値(内部値)。 */
  outputs: readonly ArrayLike<number>[];
}

export interface AutoRange {
  /** 縦の範囲(表示の単位。目盛りの端まで伸ばしたもの)。 */
  lo: number;
  hi: number;
  ticks: number[];
  /** 縦軸を切った側の出力の最大・最小(表示の単位。切っていなければ null)。 */
  clip: { over: number | null; under: number | null };
}

/** 縦軸の範囲: 目標・帯・出力が収まり、0 を含む。出力が大きく外れるときは軸を切る(T49)。 */
export function autoRange(input: AutoRangeInput): AutoRange {
  const { k } = input;
  let lo = 0;
  let hi = 0;
  const grow = (v: number): void => {
    if (!Number.isFinite(v)) return;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  };
  if (input.base) {
    grow(input.base.lo);
    grow(input.base.hi);
  } else {
    input.targets.forEach((t, i) => {
      for (let j = 0; j < t.length; j++) {
        const half = j >= input.bandFrom ? input.halves[i] : 0;
        grow((t[j] - half) * k);
        grow((t[j] + half) * k);
      }
    });
  }
  if (input.ripple) {
    grow((input.ripple.average + input.ripple.half) * k);
    grow((input.ripple.average - input.ripple.half) * k);
  }
  const fit = fitOutputRange(
    { lo, hi },
    input.outputs.map((v) => Float64Array.from(v, (x) => x * k)),
  );
  ({ lo, hi } = fit);
  const clip = { over: fit.overMax, under: fit.underMin };
  if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.06;
  if (hi > 0 && clip.over === null) hi += pad;
  if (lo < 0 && clip.under === null) lo -= pad;
  const ticks = niceTicks(lo, hi, 5);
  return { ...extendToTicks(lo, hi, ticks), ticks, clip };
}

/** 目盛りの端まで軸を伸ばして、一番上・下の目盛りが枠内に収まるようにする。 */
export function extendToTicks(lo: number, hi: number, ticks: readonly number[]): { lo: number; hi: number } {
  if (ticks.length <= 1) return { lo, hi };
  return { lo: Math.min(lo, ticks[0]), hi: Math.max(hi, ticks[ticks.length - 1]) };
}

/** 0 の高さ(下端 0・上端 1)。 */
const zeroFrac = (r: { lo: number; hi: number }): number => (r.hi > r.lo ? -r.lo / (r.hi - r.lo) : 0);

/** 0 を高さ z に置いて r の範囲(0 を含む)が入る、いちばん狭い範囲。入らなければ null。 */
function fitAt(r: { lo: number; hi: number }, z: number): { lo: number; hi: number } | null {
  const pos = Math.max(0, r.hi);
  const neg = Math.max(0, -r.lo);
  if ((pos > 0 && z >= 1) || (neg > 0 && z <= 0)) return null;
  const s = Math.max(z < 1 ? pos / (1 - z) : 0, z > 0 ? neg / z : 0);
  return s > 0 ? { lo: -z * s, hi: (1 - z) * s } : null;
}

/** 範囲を変えたら目盛りを付け直し、範囲に入った値の「切った」札を外す。 */
function refit(r: AutoRange, to: { lo: number; hi: number }): AutoRange {
  if (to.lo === r.lo && to.hi === r.hi) return r;
  const over = r.clip.over !== null && r.clip.over > to.hi ? r.clip.over : null;
  const under = r.clip.under !== null && r.clip.under < to.lo ? r.clip.under : null;
  return { lo: to.lo, hi: to.hi, ticks: niceTicks(to.lo, to.hi, 5), clip: { over, under } };
}

/**
 * 右の軸の 0(mA)を左の軸の 0(V)と同じ高さにそろえる(T184 の後)。どちらも範囲を広げるだけで縮めない。
 * 左を固定しているとき(電圧の拡大・判定区間の拡大)は右だけを合わせ、左の 0 が枠の外なら合わせない。
 * 自動のときは、0 の高さの候補(左の 0・右の 0・真ん中)のうち、広げる割合の合計がいちばん小さいものにする。
 */
export function alignZeroAxes(left: AutoRange, right: AutoRange, leftFixed: boolean): { left: AutoRange; right: AutoRange } {
  if (leftFixed) {
    const z = zeroFrac(left);
    const r = z > 0 && z < 1 ? fitAt(right, z) : null;
    return { left, right: r ? refit(right, r) : right };
  }
  let best: { cost: number; l: { lo: number; hi: number }; r: { lo: number; hi: number } } | null = null;
  for (const z of [zeroFrac(left), zeroFrac(right), 0.5]) {
    const l = fitAt(left, z);
    const r = fitAt(right, z);
    if (!l || !r) continue;
    const cost = (l.hi - l.lo) / (left.hi - left.lo) + (r.hi - r.lo) / (right.hi - right.lo);
    if (!best || cost < best.cost - 1e-12) best = { cost, l, r };
  }
  return best ? { left: refit(left, best.l), right: refit(right, best.r) } : { left, right };
}
