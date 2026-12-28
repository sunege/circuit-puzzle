import type { GraphGeometry, GraphReading } from './graph';
import { s } from './board/svg';
import { formatCursorVolts } from './labView';
import { formatPlayTime } from './playback';
import { spotAt } from './scope';

// グラフの時刻の線(T83)。縦線 .g-cursor・プローブごとの線の上の点 .g-cursor-dot・上端の時刻の札。
// 点にマウスを合わせると、その点の時刻と値を小さな札 .g-cursor-tip で出す(当たりは点より大きい透明の丸 .g-cursor-hit)。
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
const TIP_H = 16;
const HIT_R = 9;

/** 点の読みの文字(「2.31 V」「−0.52 mA」。V は水平カーソルの読みと同じ書き方)。 */
export function formatReading(r: GraphReading): string {
  if (r.unit === 'V') return formatCursorVolts(r.value);
  const x = Math.abs(r.value) < 1e-9 ? 0 : r.value;
  const abs = Math.abs(x);
  const body = `${abs >= 1000 ? abs.toFixed(0) : abs.toPrecision(3)} ${r.unit}`;
  return x < 0 ? `−${body}` : body;
}

/** 点の札の左上。点の右上に出し、枠の右端を越えるなら左、上端(時刻の札)にかかるなら下に出す。 */
export function tipPlace(box: GraphGeometry['box'], cx: number, cy: number, w: number): { x: number; y: number } {
  const x = cx + 8 + w > box.x1 ? cx - 8 - w : cx + 8;
  const y = cy - 8 - TIP_H < box.y1 + LABEL_H + 2 ? cy + 8 : cy - 8 - TIP_H;
  return { x: Math.max(box.x0, x), y };
}

export function createGraphCursor(svg: SVGSVGElement): GraphCursor {
  const line = s('line', { class: 'g-cursor' });
  const labelBg = s('rect', { class: 'g-cursor-label-bg', height: LABEL_H, rx: 3 });
  const label = s('text', { class: 'g-cursor-label', 'dominant-baseline': 'central' });
  const layer = s('g', { class: 'g-cursor-layer', 'aria-hidden': 'true' }, line, labelBg, label);
  let dots: SVGCircleElement[] = [];
  let hits: SVGCircleElement[] = [];
  let reads: SVGTextElement[] = [];
  const tipBg = s('rect', { class: 'g-cursor-tip-bg', height: TIP_H, rx: 3 });
  const tipText = s('text', { class: 'g-cursor-tip', 'dominant-baseline': 'central' });
  const tip = s('g', { class: 'g-cursor-tip-layer' }, tipBg, tipText);
  let hover: number | null = null;
  let last: { geometry: GraphGeometry; t: number; durationS: number; lab: boolean } | null = null;

  /** マウスを合わせている点の札を、今の点の位置と値で置く(なければ隠す)。 */
  const placeTip = (): void => {
    const dot = hover === null ? undefined : dots[hover];
    const r = last && hover !== null && dot && dot.style.display !== 'none' ? (last.geometry.valueAt?.(hover, last.t) ?? null) : null;
    tip.style.display = r && last ? '' : 'none';
    if (!r || !last || !dot) return;
    tipText.textContent = `${formatPlayTime(last.t, last.durationS, last.lab)}・${formatReading(r)}`;
    layer.append(tip); // いちばん上。幅を測るために先に付ける
    const w = (tipText.getComputedTextLength?.() || tipText.textContent.length * 6.2) + 8;
    const at = tipPlace(last.geometry.box, Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy')), w);
    tipBg.setAttribute('class', `g-cursor-tip-bg probe-${hover}`);
    tipBg.setAttribute('x', at.x.toFixed(1));
    tipBg.setAttribute('y', at.y.toFixed(1));
    tipBg.setAttribute('width', w.toFixed(1));
    tipText.setAttribute('x', (at.x + 4).toFixed(1));
    tipText.setAttribute('y', (at.y + TIP_H / 2).toFixed(1));
  };
  /** p 本目の点(と当たりの丸)を作る。マウスを合わせている間だけ札を出す(タッチでは出さない)。 */
  const addDot = (): void => {
    const p = dots.length;
    const dot = s('circle', { class: `g-cursor-dot probe-${last?.geometry.kind === 'iv' ? 0 : p}`, r: 4 });
    const hit = s('circle', { class: 'g-cursor-hit', r: HIT_R });
    hit.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      hover = p;
      placeTip();
    });
    hit.addEventListener('pointerleave', () => {
      if (hover !== p) return;
      hover = null;
      placeTip();
    });
    dots.push(dot);
    hits.push(hit);
    layer.append(dot, hit);
  };
  /** 点(と当たりの丸)を置くか隠す。 */
  const putDot = (p: number, x: number | null, y: number | null): void => {
    for (const el of [dots[p], hits[p]]) {
      el.style.display = x === null || y === null ? 'none' : '';
      if (x === null || y === null) continue;
      el.setAttribute('cx', x.toFixed(1));
      el.setAttribute('cy', y.toFixed(1));
    }
  };

  /** 段に分けたグラフ(readouts あり)なら、段ごとに今の値を書く。 */
  const placeReads = (geometry: GraphGeometry, t: number): void => {
    const places = geometry.readouts ?? [];
    while (reads.length < places.length) {
      const el = s('text', { class: 'g-lane-read', 'dominant-baseline': 'central' });
      reads.push(el);
      layer.append(el);
    }
    reads.forEach((el, i) => {
      const at = places[i];
      const p = at?.p ?? i;
      const r = at ? (geometry.valueAt?.(p, t) ?? null) : null;
      el.textContent = r ? formatReading(r) : '';
      if (!at) return;
      el.setAttribute('class', `g-lane-read ${at.cls ?? `probe-${p}`}`);
      el.setAttribute('x', String(at.x));
      el.setAttribute('y', at.y.toFixed(1));
    });
  };

  return {
    show(geometry, t, durationS, lab = false) {
      last = { geometry, t, durationS, lab };
      const { box } = geometry;
      const x = geometry.xAt(t);
      if (!layer.isConnected) svg.append(layer);
      // XY 表示(T98): 時刻の線と札は出さず、点の列の上の丸だけ
      for (const el of [line, labelBg, label]) el.style.display = geometry.kind === 'xy' || geometry.kind === 'iv' || geometry.kind === 'spectrum' || geometry.kind === 'bode' ? 'none' : '';
      if (geometry.kind === 'spectrum' || geometry.kind === 'bode') {
        layer.style.display = 'none';
        return;
      }
      if (geometry.kind === 'iv') {
        // I-V(T293): 線ごとに、掃引の進み(t / durationS)の位置に丸を置く(色は 1 色)
        layer.style.display = '';
        while (dots.length < geometry.paths.length) addDot();
        const f = durationS > 0 ? t / durationS : 0;
        dots.forEach((_, p) => {
          const spot = geometry.paths[p] ? spotAt(geometry.paths[p], f) : null;
          putDot(p, spot?.x ?? null, spot?.y ?? null);
        });
        placeTip();
        return;
      }
      if (geometry.kind === 'xy') {
        layer.style.display = '';
        while (dots.length < 1) addDot();
        dots.forEach((_, p) => {
          const spot = p === 0 && geometry.paths[0] ? spotAt(geometry.paths[0], durationS > 0 ? t / durationS : 0) : null;
          putDot(p, spot?.x ?? null, spot?.y ?? null);
        });
        placeTip();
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
      while (dots.length < geometry.paths.length) addDot();
      dots.forEach((_, p) => putDot(p, x, p < geometry.paths.length ? pathYAt(geometry.paths[p], x) : null));
      placeReads(geometry, t);
      placeTip();
    },
    hide() {
      layer.remove();
      for (const d of [...dots, ...hits, ...reads]) d.remove();
      dots = [];
      hits = [];
      reads = [];
      hover = null;
      last = null;
      tip.style.display = 'none';
    },
  };
}
