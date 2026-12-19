// LED の光(T46)。今の盤面の評価から、LED ごとの明るさを決めて記号に重ねる。
import type { BoardState } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import { CELL, rotatePx } from './geometry';
import { s } from './svg';

/** この電流 [A] 以上で最大の明るさ */
export const LED_FULL_AMPS = 0.02;
/** これ未満の電流 [A] では光らない(スイッチが開いている間の漏れ電流など。T135) */
export const LED_MIN_AMPS = 1e-6;
/** 明るさに使う、観測時間の終わりの割合 */
export const LED_TAIL_FRACTION = 0.2;

/** 時刻が最後の時刻 × (1 − fraction) 以上の点の平均。点がなければ 0。 */
export function tailMean(times: ArrayLike<number>, values: ArrayLike<number>, fraction = LED_TAIL_FRACTION): number {
  const n = Math.min(times.length, values.length);
  if (n === 0) return 0;
  const from = times[n - 1] * (1 - fraction) - 1e-12;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (times[i] < from) continue;
    sum += values[i];
    count++;
  }
  return count > 0 ? sum / count : 0;
}

/** 再生中の明るさに使う、時刻 t の前後の幅(観測時間に対する割合。T83) */
export const LED_AROUND_FRACTION = 0.05;

/**
 * 時刻が t − half 〜 t + half の点の平均(T83)。窓は観測時間の端で切る(端では片側だけ)。
 * 窓に点が 1 つもなければ t に最も近い点の値。点がなければ 0。times は増える向き。
 */
export function meanAround(times: ArrayLike<number>, values: ArrayLike<number>, t: number, half: number): number {
  const n = Math.min(times.length, values.length);
  if (n === 0) return 0;
  // t − half 以上の最初の添字
  const lower = (x: number): number => {
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const eps = 1e-12;
  const from = lower(t - half - eps);
  let sum = 0;
  let count = 0;
  for (let i = from; i < n && times[i] <= t + half + eps; i++) {
    sum += values[i];
    count++;
  }
  if (count > 0) return sum / count;
  const i = Math.min(n - 1, lower(t));
  const j = Math.max(0, i - 1);
  return Math.abs(times[j] - t) < Math.abs(times[i] - t) ? values[j] : values[i];
}

/** 電流が切れていても「流れ続けている」とみなす最長の切れ目 [s]。交流の半周期(1 kHz で 0.5 ms)はつなぎ、直流の立ち上がり・立ち下がりの前後には光を残さない */
export const LED_GAP_S = 0.005;

/**
 * 時刻 t の前後 half の平均電流。ただし電流(minAmps 以上)が続いている範囲の中だけで平均する。
 * t の gap 以内に電流が流れていなければ 0(電流が流れ出す前・止まったあとに光らせない)。
 * 流れている範囲は、gap より長い切れ目で区切る(gap は標本の間隔の 2 倍より短くしない)。交流は切れ目が短いのでつながって、窓の平均で安定して光る。
 * times は増える向き。
 */
export function litMeanAround(
  times: ArrayLike<number>,
  values: ArrayLike<number>,
  t: number,
  half: number,
  minAmps = LED_MIN_AMPS,
  gap = LED_GAP_S,
): number {
  const n = Math.min(times.length, values.length);
  if (n === 0) return 0;
  const g = Math.max(gap, n > 1 ? 2 * (times[1] - times[0]) : 0);
  const eps = 1e-12;
  const on = (i: number): boolean => values[i] >= minAmps;
  // t 以前で最後の添字
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t + eps) lo = mid + 1;
    else hi = mid;
  }
  const before = lo - 1;
  // t に最も近い、電流が流れている標本(g 以内)
  let left = -1;
  for (let i = before; i >= 0 && times[i] >= t - g - eps; i--) {
    if (on(i)) {
      left = i;
      break;
    }
  }
  let right = -1;
  for (let i = before + 1; i < n && times[i] <= t + g + eps; i++) {
    if (on(i)) {
      right = i;
      break;
    }
  }
  if (left < 0 && right < 0) return 0;
  const seed = left < 0 ? right : right < 0 ? left : t - times[left] <= times[right] - t ? left : right;
  // seed から、g 以内でつながる標本を窓の中で広げる
  let first = seed;
  for (let i = seed - 1; i >= 0 && times[i] >= t - half - eps; i--) {
    if (!on(i)) continue;
    if (times[first] - times[i] > g + eps) break;
    first = i;
  }
  let last = seed;
  for (let i = seed + 1; i < n && times[i] <= t + half + eps; i++) {
    if (!on(i)) continue;
    if (times[i] - times[last] > g + eps) break;
    last = i;
  }
  let sum = 0;
  for (let i = first; i <= last; i++) sum += values[i];
  return sum / (last - first + 1);
}

/** 平均電流 [A] → 明るさ 0〜1。0 mA 以下で 0、LED_FULL_AMPS 以上で 1、その間は比例。 */
export function ledBrightness(amps: number): number {
  if (!(amps > 0)) return 0;
  return Math.min(1, amps / LED_FULL_AMPS);
}

export interface LedGlow {
  id: string;
  /** 記号の中央(ワールド座標 px) */
  x: number;
  y: number;
  /** 部品の原点(ワールド座標 px)と向き。本体の三角を塗るのに使う */
  ox: number;
  oy: number;
  rot: number;
  /** 明るさ 0〜1(0 より大きいものだけ返す) */
  level: number;
}

/**
 * 盤の LED ごとの光。位置は board(今描いている盤面)、電流は評価(部品 id で引く)から。
 * 評価がない・検証エラーがある盤は光らせない。
 * around があれば時刻 around.t の前後 around.half の、電流が続いている範囲の平均(`litMeanAround`。再生中。T83。電流が流れ出す前・止まったあとは光らない)、なければ最後の 20% の平均。
 * 焼けた LED(`burned`)は、焼けた時刻 atS に届いていれば(around なしは届いた扱い)光らない(T135)。
 */
export function ledGlows(
  board: BoardState,
  evaluation: Pick<Evaluation, 'issues' | 'sim' | 'burned'> | null,
  around?: { t: number; half: number },
): LedGlow[] {
  const sim = evaluation?.sim;
  if (!sim || evaluation.issues.length > 0) return [];
  const out: LedGlow[] = [];
  for (const part of board.parts) {
    if (part.type !== 'led') continue;
    const burn = evaluation.burned.find((b) => b.partId === part.id);
    if (burn && burn.atS <= (around ? around.t : Infinity) + 1e-9) continue;
    const series = sim.currents[part.id];
    if (!series) continue;
    const amps = around ? litMeanAround(sim.times, series, around.t, around.half) : tailMean(sim.times, series);
    const level = amps < LED_MIN_AMPS ? 0 : ledBrightness(amps); // 漏れ電流(nA)では光らせない
    if (level <= 0) continue;
    const [mx, my] = rotatePx(40, 0, part.rot);
    out.push({ id: part.id, x: part.x * CELL + mx, y: part.y * CELL + my, ox: part.x * CELL, oy: part.y * CELL, rot: part.rot, level });
  }
  return out;
}

const LAYER_CLASS = 'led-glow-layer';
const BLUR_ID = 'led-glow-blur';
const CORE_BLUR_ID = 'led-core-blur';

/** 光の円の半径と不透明度(level 0〜1)。外側のにじみと芯(T137)。 */
export function glowShape(level: number): { outerR: number; outerOpacity: number; coreR: number; coreOpacity: number } {
  return {
    outerR: 14 + 16 * level,
    outerOpacity: 0.35 + 0.55 * level,
    coreR: 4 + 5 * level,
    coreOpacity: 0.55 + 0.45 * level,
  };
}

/**
 * svg の光の層を描き直す(前の層は消す)。光は操作の邪魔にならないよう pointer-events を切る。
 * 電位の色の層・電流の流れの層より上に見せるため、svg の最後の子に足す(T137)。
 */
export function renderLedGlows(svg: SVGSVGElement, glows: readonly LedGlow[]): void {
  svg.querySelector(`.${LAYER_CLASS}`)?.remove();
  if (glows.length === 0) return;
  const blur = (id: string, dev: number): SVGElement =>
    s('filter', { id, x: '-100%', y: '-100%', width: '300%', height: '300%' }, s('feGaussianBlur', { stdDeviation: dev }));
  const layer = s(
    'g',
    { class: LAYER_CLASS, 'aria-hidden': 'true' },
    s('defs', {}, blur(BLUR_ID, 8), blur(CORE_BLUR_ID, 2)),
    ...glows.map((g) =>
      s(
        'g',
        { 'data-led': g.id },
        s('polygon', {
          class: 'led-glow-body',
          points: '28,-13 28,13 52,0',
          transform: `translate(${g.ox} ${g.oy}) rotate(${g.rot})`,
          'fill-opacity': g.level.toFixed(3),
          'data-led': g.id,
        }),
        ...glowCircles(g),
      ),
    ),
  );
  // 熱い印の波線(T135)は光より上に見せる(T140)。すでにあればその手前に入れる。
  const heat = svg.querySelector('.burn-heat');
  if (heat) svg.insertBefore(layer, heat);
  else svg.append(layer);
}

function glowCircles(g: LedGlow): SVGElement[] {
  const sh = glowShape(g.level);
  return [
    s('circle', {
      cx: g.x,
      cy: g.y,
      r: sh.outerR,
      class: 'led-glow',
      filter: `url(#${BLUR_ID})`,
      opacity: sh.outerOpacity.toFixed(3),
      'data-led': g.id,
    }),
    s('circle', {
      cx: g.x,
      cy: g.y,
      r: sh.coreR,
      class: 'led-core',
      filter: `url(#${CORE_BLUR_ID})`,
      opacity: sh.coreOpacity.toFixed(3),
      'data-led': g.id,
    }),
  ];
}
