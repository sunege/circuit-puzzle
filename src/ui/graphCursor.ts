import type { GraphGeometry } from './graph';
import { s } from './board/svg';
import { formatPlayTime } from './playback';
import { spotAt } from './scope';

// グラフの時刻の線(T83)。縦線 .g-cursor・プローブごとの線の上の点 .g-cursor-dot・上端の時刻の札。
// renderGraph が svg を作り直すと外れるので、描き直すたびに show で付け直す(位置だけ変える)。

export interface GraphCursor {
  /** 時刻 t の位置に出す(geometry は直前に描いたグラフの座標)。 */
  show(geometry: GraphGeometry, t: number, durationS: number, lab?: boolean): void;
  hide(): void;
}

/** 点列(x は増える向き)の、画面の x での y。範囲の外なら null。 */
export function pathYAt(xy: ArrayLike<number>, x: number): number | null {
  const n = Math.floor(xy.length / 2);
  if (n === 0) return null;
  if (x < xy[0] - 0.5 || x > xy[(n - 1) * 2] + 0.5) return null;
  if (n === 1) return xy[1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xy[mid * 2] <= x) lo = mid;
    else hi = mid;
  }
  const xa = xy[lo * 2];
  const xb = xy[hi * 2];
  const k = xb > xa ? Math.min(1, Math.max(0, (x - xa) / (xb - xa))) : 0;
  return xy[lo * 2 + 1] + (xy[hi * 2 + 1] - xy[lo * 2 + 1]) * k;
}

const LABEL_H = 15;

export function createGraphCursor(svg: SVGSVGElement): GraphCursor {
  const line = s('line', { class: 'g-cursor' });
  const labelBg = s('rect', { class: 'g-cursor-label-bg', height: LABEL_H, rx: 3 });
  const label = s('text', { class: 'g-cursor-label', 'dominant-baseline': 'central' });
  const layer = s('g', { class: 'g-cursor-layer', 'aria-hidden': 'true' }, line, labelBg, label);
  let dots: SVGCircleElement[] = [];

  return {
    show(geometry, t, durationS, lab = false) {
      const { box } = geometry;
      const x = geometry.xAt(t);
      if (!layer.isConnected) svg.append(layer);
      // XY 表示(T98): 時刻の線と札は出さず、点の列の上の丸だけ
      for (const el of [line, labelBg, label]) el.style.display = geometry.kind === 'xy' || geometry.kind === 'spectrum' || geometry.kind === 'bode' ? 'none' : '';
      if (geometry.kind === 'spectrum' || geometry.kind === 'bode') {
        layer.style.display = 'none';
        return;
      }
      if (geometry.kind === 'xy') {
        layer.style.display = '';
        while (dots.length < 1) {
          const dot = s('circle', { class: 'g-cursor-dot probe-0', r: 4 });
          dots.push(dot);
          layer.append(dot);
        }
        dots.forEach((dot, p) => {
          dot.style.display = p === 0 && geometry.paths[0] ? '' : 'none';
          if (p !== 0 || !geometry.paths[0]) return;
          const spot = spotAt(geometry.paths[0], durationS > 0 ? t / durationS : 0);
          dot.setAttribute('cx', spot.x.toFixed(1));
          dot.setAttribute('cy', spot.y.toFixed(1));
        });
        return;
      }
      const inside = x >= box.x0 - 0.5 && x <= box.x1 + 0.5;
      layer.style.display = inside ? '' : 'none';
      if (!inside) return;
      line.setAttribute('x1', x.toFixed(1));
      line.setAttribute('x2', x.toFixed(1));
      line.setAttribute('y1', String(box.y1));
      line.setAttribute('y2', String(box.y0));
      // 札は線の右に出し、右端に近ければ左に出す
      label.textContent = formatPlayTime(t, durationS, lab);
      const w = label.textContent.length * 6.4 + 8;
      const left = x + w + 2 > box.x1 ? x - w - 2 : x + 2;
      labelBg.setAttribute('x', left.toFixed(1));
      labelBg.setAttribute('y', String(box.y1 + 1));
      labelBg.setAttribute('width', w.toFixed(1));
      label.setAttribute('x', (left + 4).toFixed(1));
      label.setAttribute('y', String(box.y1 + 1 + LABEL_H / 2));
      // プローブごとの点
      while (dots.length < geometry.paths.length) {
        const dot = s('circle', { class: `g-cursor-dot probe-${dots.length}`, r: 4 });
        dots.push(dot);
        layer.append(dot);
      }
      dots.forEach((dot, p) => {
        const y = p < geometry.paths.length ? pathYAt(geometry.paths[p], x) : null;
        dot.style.display = y === null ? 'none' : '';
        if (y === null) return;
        dot.setAttribute('cx', x.toFixed(1));
        dot.setAttribute('cy', y.toFixed(1));
      });
    },
    hide() {
      layer.remove();
      for (const d of dots) d.remove();
      dots = [];
    },
  };
}
