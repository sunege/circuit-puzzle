import { getTarget } from '../stages/target';
import type { StageDef } from '../stages/types';
import { s } from './board/svg';

/** サムネイルの viewBox の大きさ(横 3 : 縦 2)。 */
export const THUMB_W = 150;
export const THUMB_H = 100;
/** 線が枠に触れないための上下左右の余白。 */
const PAD = 8;

export interface ThumbRange {
  lo: number;
  hi: number;
}

/** 縦の範囲。0 とすべての点を含み、上下に少し余白を足す。平らな線でも幅 0 にしない。 */
export function thumbRange(series: ArrayLike<number>[]): ThumbRange {
  let lo = 0;
  let hi = 0;
  for (const t of series) {
    for (let i = 0; i < t.length; i++) {
      const v = t[i];
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (hi === lo) return { lo: lo - 0.5, hi: hi + 0.5 };
  const pad = (hi - lo) * 0.08;
  return { lo: lo < 0 ? lo - pad : lo, hi: hi > 0 ? hi + pad : hi };
}

/** 値 v の縦の位置(viewBox の座標)。 */
export function thumbY(v: number, range: ThumbRange, h = THUMB_H, pad = PAD): number {
  return h - pad - ((h - 2 * pad) * (v - range.lo)) / (range.hi - range.lo);
}

/** 点列を、横に等間隔に並べた折れ線の path(`M x,y L x,y …`)にする。 */
export function thumbPath(series: ArrayLike<number>, range: ThumbRange, w = THUMB_W, h = THUMB_H, pad = PAD): string {
  const n = series.length;
  if (n === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = pad + ((w - 2 * pad) * i) / Math.max(1, n - 1);
    const y = thumbY(series[i], range, h, pad);
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return parts.join(' ');
}

/** 上の包絡線 hi と下の包絡線 lo の間を塗る閉じた path(envelope の面。T220)。 */
export function thumbBand(hi: ArrayLike<number>, lo: ArrayLike<number>, range: ThumbRange): string {
  const down = thumbPath(lo, range).split(' ').reverse().map((p) => `L${p.slice(1)}`);
  return `${thumbPath(hi, range)} ${down.join(' ')} Z`;
}

/** 線から 0 までを塗る閉じた path(クリア済みのカードだけ CSS で塗る。spec 3.73)。 */
export function thumbArea(series: ArrayLike<number>, range: ThumbRange): string {
  if (series.length === 0) return '';
  const y0 = thumbY(0, range).toFixed(1);
  return `${thumbPath(series, range)} L${THUMB_W - PAD},${y0} L${PAD},${y0} Z`;
}

/** 目標波形の小さな図。軸・目盛りの数字はなく、0 の基準線だけを薄く描く。 */
export function stageThumb(stage: StageDef): SVGSVGElement {
  const target = getTarget(stage);
  const bands = stage.judge.type === 'envelope' ? target.envelope : undefined; // 振動する波は 200 点だと塗りつぶしに見えるので、上下の包絡線の帯で描く(T220)
  const range = thumbRange(bands ? bands.flatMap((b) => [b.hi, b.lo]) : target.samples);
  const svg = s('svg', {
    class: 'thumb',
    viewBox: `0 0 ${THUMB_W} ${THUMB_H}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });

  // ripple の面は判定区間(fromS 以降)の背景を薄く塗る
  if (stage.judge.type === 'ripple') {
    const frac = Math.min(1, Math.max(0, stage.judge.fromS / stage.durationS));
    const x = PAD + (THUMB_W - 2 * PAD) * frac;
    svg.append(s('rect', { class: 'thumb-judge', x, y: 0, width: THUMB_W - x, height: THUMB_H }));
  }

  const zero = thumbY(0, range);
  svg.append(s('line', { class: 'thumb-zero', x1: 0, x2: THUMB_W, y1: zero, y2: zero }));
  if (bands) {
    bands.forEach((b, p) => {
      const up = thumbPath(b.hi, range);
      svg.append(s('path', { class: `thumb-band probe-${p}`, d: thumbBand(b.hi, b.lo, range) }));
      svg.append(s('path', { class: `thumb-line probe-${p}`, d: up }));
      svg.append(s('path', { class: `thumb-line probe-${p}`, d: thumbPath(b.lo, range) }));
    });
    return svg;
  }
  if (target.samples.length > 0) svg.append(s('path', { class: 'thumb-area', d: thumbArea(target.samples[0], range) }));
  target.samples.forEach((t, p) => {
    svg.append(s('path', { class: `thumb-line probe-${p}`, d: thumbPath(t, range) }));
  });
  return svg;
}
