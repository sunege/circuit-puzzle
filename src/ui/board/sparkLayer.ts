// 火花の見せ方。盤の時刻が火花の時刻を通ったら、部品のすき間に稲妻と飛び散る粒を短く出す。
// `prefers-reduced-motion` では動かさず、火花の時刻から後ろの間、稲妻だけを置く。
import type { SparkGap } from '../../board/sparks';
import { CELL } from './geometry';
import { s } from './svg';

export const SPARK_CLASS = 'spark-burst';
/** 火花 1 回の長さ [ms](spark.css の動きより少し長い) */
export const SPARK_MS = 900;
/** 同じすき間で次の火花を出すまでの最短の間 [ms](速いスイッチングで重なりすぎないように) */
const SPARK_GAP_MS = 150;
const EPS = 1e-9;
const PARTICLES = 12;

/** 時刻が prev から t へ進む間に、火花の時刻を通ったか(prev < 時刻 ≤ t)。戻るときは false。純粋。 */
export function sparksBetween(times: readonly number[], prev: number, t: number): boolean {
  return times.some((at) => at > prev + EPS && at <= t + EPS);
}

/** 長さ len [px] の稲妻の折れ線(x 軸に沿って −len/2 → len/2)。seed で形を変える。純粋。 */
export function boltPath(len: number, seed: number): string {
  const n = 6;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const edge = i === 0 || i === n;
    const y = edge ? 0 : (i % 2 === 0 ? 1 : -1) * (4 + ((seed * 7 + i * 5) % 6));
    return `${((i / n - 0.5) * len).toFixed(1)} ${y}`;
  });
  return `M ${pts.join(' L ')}`;
}

export interface SparkLayer {
  /** 測定のたびに、火花のすき間を渡す(時刻は始まりの前に戻る)。 */
  set(gaps: readonly SparkGap[]): void;
  /** 盤の時刻を渡す。quiet なら時刻だけ合わせて火花は出さない。 */
  setTime(t: number, quiet?: boolean): void;
  /** 盤が描き直されて外れていたら付け直す。 */
  reattach(): void;
  clear(): void;
}

function drawBurst(gap: SparkGap, reduced: boolean): SVGGElement {
  const [x0, y0, x1, y1] = [gap.from.x, gap.from.y, gap.to.x, gap.to.y].map((v) => v * CELL);
  const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const g = s('g', {
    class: reduced ? `${SPARK_CLASS} still` : SPARK_CLASS,
    transform: `translate(${(x0 + x1) / 2} ${(y0 + y1) / 2}) rotate(${angle})`,
    'aria-hidden': 'true',
  });
  if (!reduced) g.append(s('circle', { class: 'spark-flash', r: 30 }));
  for (let k = 0; k < (reduced ? 1 : 3); k++) {
    const d = boltPath(len, k + 1);
    g.append(s('g', { class: `spark-bolt spark-bolt-${k}` }, s('path', { class: 'spark-edge', d }), s('path', { class: 'spark-core', d })));
  }
  if (!reduced) {
    for (let k = 0; k < PARTICLES; k++) {
      const spin = (360 / PARTICLES) * k + ((k * 13) % 17);
      const reach = 34 + ((k * 11) % 26);
      const dot = s('line', { class: 'spark-dot', x1: 0, y1: 0, x2: 7, y2: 0 });
      dot.style.setProperty('--reach', `${reach}px`);
      g.append(s('g', { transform: `rotate(${spin})` }, dot));
    }
  }
  return g;
}

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createSparkLayer(svg: SVGSVGElement): SparkLayer {
  let gaps: readonly SparkGap[] = [];
  let now = -1;
  const shown = new Map<SparkGap, { el: SVGGElement; timer: number; at: number }>();

  const remove = (gap: SparkGap): void => {
    const b = shown.get(gap);
    if (!b) return;
    window.clearTimeout(b.timer);
    b.el.remove();
    shown.delete(gap);
  };
  const removeAll = (): void => [...shown.keys()].forEach(remove);

  const fire = (gap: SparkGap): void => {
    const at = performance.now();
    if (at - (shown.get(gap)?.at ?? -Infinity) < SPARK_GAP_MS) return;
    remove(gap);
    const el = drawBurst(gap, false);
    svg.append(el);
    shown.set(gap, { el, at, timer: window.setTimeout(() => remove(gap), SPARK_MS) });
  };

  /** 動かさない見せ方: 火花の時刻から後ろの間だけ稲妻を置く */
  const place = (gap: SparkGap, on: boolean): void => {
    if (on === shown.has(gap)) return;
    if (!on) return remove(gap);
    const el = drawBurst(gap, true);
    svg.append(el);
    shown.set(gap, { el, at: 0, timer: 0 });
  };

  return {
    set(next) {
      removeAll();
      gaps = next;
      now = -1;
    },
    setTime(t, quiet = false) {
      const prev = now;
      now = t;
      if (gaps.length === 0) return;
      const reduced = reducedMotion();
      for (const gap of gaps) {
        if (reduced) place(gap, gap.times[0] <= t + EPS);
        else if (!quiet && sparksBetween(gap.times, prev, t)) fire(gap);
      }
    },
    reattach() {
      for (const { el } of shown.values()) if (!el.isConnected) svg.append(el);
    },
    clear() {
      removeAll();
      gaps = [];
      now = -1;
    },
  };
}
