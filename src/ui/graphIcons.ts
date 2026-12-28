// 実験室のグラフの見出し行のボタンの絵。viewBox 24×24 の線の絵で、色はボタンの文字色(styles/graph.css の .graph-icon)。
import { s } from './board/svg';
import type { GraphMode } from './labView';

export type GraphIconName = GraphMode | 'view' | 'measure' | 'cursor' | 'sound' | 'stop' | 'csv' | 'full' | 'full-exit';

const path = (d: string, cls = ''): SVGElement => s('path', { d, class: cls });

const ICONS: Readonly<Record<GraphIconName, () => SVGElement[]>> = {
  // グラフの種類(今の種類の絵をボタンに出す)
  wave: () => [path('M2 12C4.5 3.5 9.5 3.5 12 12S19.5 20.5 22 12')],
  timing: () => [path('M2 8H7V3H14V8H22M2 20H11V15H18V20H22')],
  xy: () => [path('M12 2V22M2 12H22', 'gi-thin'), s('ellipse', { cx: 12, cy: 12, rx: 8.5, ry: 4.5, transform: 'rotate(-45 12 12)' })],
  iv: () => [path('M4 3V20H21', 'gi-thin'), path('M5 18.5H11C15.5 18.5 17 13 18 5')],
  spectrum: () => [path('M3 20H21', 'gi-thin'), path('M6 20V10M10 20V4M14 20V13M18 20V16', 'gi-bold')],
  bode: () => [path('M4 3V20H21', 'gi-thin'), path('M4 8H10C14.5 8 16.5 13 20 18')],
  // 表示(拡大)
  view: () => [s('circle', { cx: 10.5, cy: 10.5, r: 7 }), path('M15.7 15.7L21 21M7.5 10.5H13.5M10.5 7.5V13.5')],
  // 自動測定(定規)
  measure: () => [
    s('g', { transform: 'rotate(-45 12 12)' }, s('rect', { x: 1.5, y: 8, width: 21, height: 8, rx: 1.5 }), path('M6 8V11M10 8V12.5M14 8V11M18 8V12.5')),
  ],
  // 水平カーソル(つまみの付いた 2 本の点線)
  cursor: () => [path('M2 3.8L7.5 7L2 10.2ZM2 13.8L7.5 17L2 20.2Z', 'gi-fill'), path('M9.5 7H22M9.5 17H22', 'gi-dash')],
  sound: () => [path('M3 9H7L12 4.5V19.5L7 15H3Z'), path('M15.5 9A4.5 4.5 0 0 1 15.5 15M18.5 6.5A8.5 8.5 0 0 1 18.5 17.5')],
  stop: () => [s('rect', { class: 'gi-fill', x: 6, y: 6, width: 12, height: 12, rx: 1.5 })],
  // ファイルに保存
  csv: () => [path('M5 3H14L19 8V21H5ZM14 3V8H19'), path('M12 10.5V17.5M9 14.5L12 17.5L15 14.5')],
  full: () => [path('M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15')],
  'full-exit': () => [path('M9 4V9H4M20 9H15V4M15 20V15H20M4 15H9V20')],
};

export function graphIcon(name: GraphIconName): SVGSVGElement {
  return s('svg', { class: 'graph-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', 'data-icon': name }, ...ICONS[name]());
}

/** ボタンの中身を絵にする(同じ絵なら作り直さない)。 */
export function setGraphIcon(el: HTMLElement, name: GraphIconName): void {
  if (el.dataset.icon === name) return;
  el.dataset.icon = name;
  el.replaceChildren(graphIcon(name));
}
