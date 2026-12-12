import { SOURCE_RESISTANCE, stampSource } from './stamps';
import type { System } from './stamps';
import type { ElementSpec } from './types';

export type PenSpec = Extract<ElementSpec, { kind: 'pen' }>;

/** 周の境目の丸め誤差の許容幅(t·loops/T が整数のすぐ手前でも次の周の始点として扱う) */
const FRAC_EPS = 1e-9;

/**
 * お絵かきペン(T296)の時刻 t の位置 [V, V]。
 * 最後の点から最初の点へ閉じた折れ線(長さ L)に沿って、始点から frac(t·loops/durationS)·L だけ進んだ点。
 * 点が 0 個なら (0, 0)、L = 0 なら最初の点。
 */
export function penPoint(points: readonly (readonly [number, number])[], loops: number, durationS: number, t: number): [number, number] {
  const count = points.length;
  if (count === 0) return [0, 0];
  const first = points[0];
  let total = 0;
  for (let k = 0; k < count; k++) {
    const a = points[k];
    const b = points[(k + 1) % count];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  if (total === 0) return [first[0], first[1]];
  const u = (t * loops) / durationS;
  let left = Math.max(0, u - Math.floor(u + FRAC_EPS)) * total;
  for (let k = 0; k < count; k++) {
    const a = points[k];
    const b = points[(k + 1) % count];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= len && len > 0) {
      const r = left / len;
      return [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r];
    }
    left -= len;
  }
  return [first[0], first[1]]; // 丸めで余ったときは始点(= 閉じた終点)
}

/** X・Y の起電力 [V](GND に対して。内部抵抗は信号源と同じ) */
export const penEmf = (el: PenSpec, t: number): [number, number] => penPoint(el.points, el.loops, el.durationS, t);

/** X・Y のノートン等価(x–GND・y–GND) */
export function stampPen(sys: System, el: PenSpec, t: number): void {
  const [ex, ey] = penEmf(el, t);
  stampSource(sys, el.x, 0, ex);
  stampSource(sys, el.y, 0, ey);
}

/** X・Y の端子から外へ流れ出る電流 [A](vx・vy = 端子の電位) */
export function penAmps(el: PenSpec, t: number, vx: number, vy: number): [number, number] {
  const [ex, ey] = penEmf(el, t);
  return [(ex - vx) / SOURCE_RESISTANCE, (ey - vy) / SOURCE_RESISTANCE];
}
