import { sweepProgress } from './measure';
import type { GraphGeometry } from './graph';
import { s } from './board/svg';

/** 掃引にかける時間。面の観測時間によらず一定。 */
export const SWEEP_MS = 1200;
/** 直近のこの割合(掃引幅に対して)だけ、太く明るく描く。蛍光面の残光のイメージ。 */
export const HOT_FRACTION = 0.15;

/**
 * 点列(画面座標 [x0, y0, x1, y1, …])の、小数の添字 from〜to の部分を points 属性の文字列にする。
 * 端は隣の点の間を補間する。点が 1 つもなければ空文字。
 */
export function sliceSweep(xy: ArrayLike<number>, from: number, to: number): string {
  const n = Math.floor(xy.length / 2);
  if (n === 0 || to < from) return '';
  const last = n - 1;
  const lo = Math.min(last, Math.max(0, from));
  const hi = Math.min(last, Math.max(0, to));
  const at = (f: number): [number, number] => {
    const i = Math.min(last - 1, Math.floor(f));
    if (last === 0) return [xy[0], xy[1]];
    const k = f - i;
    return [xy[i * 2] + (xy[i * 2 + 2] - xy[i * 2]) * k, xy[i * 2 + 1] + (xy[i * 2 + 3] - xy[i * 2 + 1]) * k];
  };
  const pts: string[] = [];
  const [sx, sy] = at(lo);
  pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
  for (let i = Math.floor(lo) + 1; i < hi; i++) pts.push(`${xy[i * 2].toFixed(1)},${xy[i * 2 + 1].toFixed(1)}`);
  const [ex, ey] = at(hi);
  pts.push(`${ex.toFixed(1)},${ey.toFixed(1)}`);
  return pts.join(' ');
}

/** 輝点の位置(掃引の進み具合 f のときの、点列の上の座標)。 */
export function spotAt(xy: ArrayLike<number>, f: number): { x: number; y: number } {
  const n = Math.floor(xy.length / 2);
  if (n === 0) return { x: 0, y: 0 };
  const pos = Math.min(n - 1, Math.max(0, f * (n - 1)));
  const i = Math.min(Math.max(0, n - 2), Math.floor(pos));
  if (n === 1) return { x: xy[0], y: xy[1] };
  const k = pos - i;
  return { x: xy[i * 2] + (xy[i * 2 + 2] - xy[i * 2]) * k, y: xy[i * 2 + 1] + (xy[i * 2 + 3] - xy[i * 2 + 1]) * k };
}

export interface Scope {
  /** 演出を飛ばして終わらせる(onDone が呼ばれる)。 */
  skip(): void;
  /** 何もせずに片づける(onDone は呼ばれない)。 */
  cancel(): void;
}

export interface ScopeOptions {
  durationMs?: number;
  /** 演出が終わった(または飛ばされた)とき 1 回だけ呼ばれる。呼ばれる前に輝点の層は片づけてある。 */
  onDone(): void;
  /** 毎フレーム、掃引の進み具合 f(0〜1)で呼ばれる(盤の電流の流れを輝点の時刻に合わせるのに使う)。 */
  onProgress?(f: number): void;
}

/** 目標のグラフの上で、輝点が左から右へ走って出力の線を描く演出。描画は svg の上に重ねた層で行う。 */
export function playScope(svg: SVGSVGElement, geometry: GraphGeometry, opts: ScopeOptions): Scope {
  const duration = opts.durationMs ?? SWEEP_MS;
  const glow = s('filter', { id: 'g-scope-glow', x: '-100%', y: '-100%', width: '300%', height: '300%' }, s('feGaussianBlur', { stdDeviation: 3 }));
  const layer = s('g', { class: 'g-scope' }, s('defs', {}, glow));
  const trails: SVGElement[] = [];
  const hots: SVGElement[] = [];
  const spots: { halo: SVGElement; core: SVGElement }[] = [];
  geometry.paths.forEach((_, p) => {
    const trail = s('polyline', { class: `g-out probe-${p}` });
    const hot = s('polyline', { class: `g-out-hot probe-${p}`, filter: 'url(#g-scope-glow)' });
    const halo = s('circle', { class: `g-spot-halo probe-${p}`, r: 8, filter: 'url(#g-scope-glow)' });
    const core = s('circle', { class: `g-spot probe-${p}`, r: 3.5 });
    trails.push(trail);
    hots.push(hot);
    spots.push({ halo, core });
    layer.append(trail, hot, halo, core);
  });
  svg.append(layer);

  const draw = (f: number): void => {
    geometry.paths.forEach((xy, p) => {
      const last = Math.max(1, geometry.n - 1);
      const head = f * last;
      trails[p].setAttribute('points', sliceSweep(xy, 0, head));
      hots[p].setAttribute('points', sliceSweep(xy, Math.max(0, head - HOT_FRACTION * last), head));
      const { x, y } = spotAt(xy, f);
      for (const c of [spots[p].halo, spots[p].core]) {
        c.setAttribute('cx', String(x));
        c.setAttribute('cy', String(y));
      }
    });
  };

  let frame = 0;
  let finished = false;
  const start = performance.now();
  const tick = (now: number): void => {
    frame = 0;
    const f = sweepProgress(now - start, duration);
    draw(f);
    opts.onProgress?.(f);
    if (f >= 1) finish();
    else frame = requestAnimationFrame(tick);
  };
  const dispose = (): void => {
    finished = true;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    layer.remove();
  };
  function finish(): void {
    if (finished) return;
    dispose();
    opts.onDone();
  }
  draw(0);
  frame = requestAnimationFrame(tick);

  return { skip: finish, cancel: () => !finished && dispose() };
}
