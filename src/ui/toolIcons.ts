// 盤の道具の行のボタンの絵と組み立て。表示と編集は線の絵(viewBox 24×24・色は CSS)、テスターとオシロは作業机の飾りの絵。
import { s } from './board/svg';
import { deskIcon } from './deskIcons';
import { h } from './dom';

export type ToolIconName = 'help' | 'zoom-out' | 'zoom-in' | 'fit' | 'tester' | 'scope' | 'select' | 'erase' | 'paste';

const path = (d: string, cls = ''): SVGElement => s('path', { d, class: cls });
const lens = (): SVGElement[] => [s('circle', { cx: 10, cy: 10, r: 7 }), path('M15.2 15.2L21 21')];

const LINE_ICONS: Readonly<Record<Exclude<ToolIconName, 'tester' | 'scope'>, () => SVGElement[]>> = {
  help: () => [s('circle', { cx: 12, cy: 12, r: 9.5 }), path('M9 9.5a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.1-1.5 2.4M12 17.8v.2')],
  'zoom-out': () => [...lens(), path('M6.5 10H13.5')],
  'zoom-in': () => [...lens(), path('M6.5 10H13.5M10 6.5V13.5')],
  // 全体: 四隅の枠
  fit: () => [path('M3 8V3H8M16 3H21V8M21 16V21H16M8 21H3V16'), s('rect', { x: 8, y: 9, width: 8, height: 6, rx: 1 })],
  // 範囲: 点線の四角
  select: () => [s('rect', { class: 'bi-dash', x: 3.5, y: 5, width: 17, height: 14, rx: 1 })],
  // 消す: 消しゴム
  erase: () => [path('M8.5 19L3.5 14L13.5 4L20.5 11L12.5 19ZM8.5 9L15.5 16M8.5 19H21')],
  // 貼り付け: クリップボード
  paste: () => [path('M8 5H5V21H19V5H16'), s('rect', { x: 8, y: 3, width: 8, height: 4, rx: 1 }), path('M8.5 12H15.5M8.5 16H15.5')],
};

export function toolIcon(name: ToolIconName): SVGSVGElement {
  if (name === 'tester') return deskIcon('desk-tester');
  if (name === 'scope') return deskIcon('desk-scope');
  return s('svg', { class: 'board-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', 'data-icon': name }, ...LINE_ICONS[name]());
}

/** 道具の行のボタンの役割。色分けに使う(styles/boardTools.css)。 */
export type ToolKind = 'view' | 'measure' | 'edit';

/** 絵の下に小さな文字を置く、道具の行の同じ大きさのボタン。 */
export function toolButton(cls: string, kind: ToolKind, icon: ToolIconName, label: string, attrs: Record<string, string>): HTMLButtonElement {
  return h(
    'button',
    { class: `btn board-tool tool-${kind} ${cls}`, type: 'button', ...attrs },
    toolIcon(icon),
    h('span', { class: 'board-tool-label' }, label),
  );
}
