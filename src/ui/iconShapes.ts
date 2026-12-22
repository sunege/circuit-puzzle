// 塗りの小さな絵(viewBox 40×40)を組み立てる共通の部品。色は styles/desk.css の .di-*。
import { s } from './board/svg';

export type Shape = SVGElement;

export const line = (d: string, cls = 'di-line'): Shape => s('path', { class: cls, d });
export const rect = (x: number, y: number, w: number, hh: number, cls: string, rx = 0): Shape =>
  s('rect', { class: cls, x, y, width: w, height: hh, rx });
export const circle = (cx: number, cy: number, r: number, cls: string): Shape => s('circle', { class: cls, cx, cy, r });
/** 輪郭つきの塗り。 */
export const fill = (d: string, cls: string): Shape => s('path', { class: `${cls} di-edge`, d });

/** 絵の外側(`data-desk` は絵の名前)。 */
export const svgOf = (id: string, draw: () => Shape[]): SVGSVGElement =>
  s('svg', { class: 'desk-icon', 'data-desk': id, viewBox: '0 0 40 40', 'aria-hidden': 'true' }, ...draw());
