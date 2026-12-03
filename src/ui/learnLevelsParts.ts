// 高さの図の、段の間の素子の記号と導線(T182)。置き場所は src/learn/levelsParts.ts。
import type { LevelLink } from '../learn/levels';
import type { PlacedPart } from '../learn/levelsParts';
import { symbolShapes } from './board/symbols';
import { s } from './board/svg';

let clipSeq = 0;
/** 記号の線の太さ(画面の px)。倍率をかけても盤の記号より細くなりすぎないようにする */
const STROKE = 2;

/** 素子の記号。リードは切って、導線(実線)につなぐ。 */
function partEl(p: PlacedPart): SVGElement {
  if (p.type === 'box') {
    const w = 40 * p.k;
    return s(
      'g',
      { class: 'lv-box' },
      s('rect', { x: p.x - w / 2, y: p.y - w / 2, width: w, height: w, rx: 4 * p.k + 1, class: 'lv-box-body' }),
      s('text', { x: p.x, y: p.y + w * 0.28, 'text-anchor': 'middle', class: 'lv-box-q', 'font-size': w * 0.8 }, '?'),
    );
  }
  const id = `lv-clip-${clipSeq++}`;
  const transform = `translate(${p.x} ${p.y}) rotate(${p.rot}) scale(${p.k}) translate(${-p.c} 0)`;
  return s(
    'g',
    { class: 'lv-part', transform, style: `--lvw:${(STROKE / p.k).toFixed(2)}px` },
    s('clipPath', { id }, s('rect', { x: p.b0 - 2, y: -40, width: p.b1 - p.b0 + 4, height: 80 })),
    s('g', { 'clip-path': `url(#${id})` }, ...symbolShapes(p.type)),
  );
}

/** 隣の段の間のつなぎ。素子があれば導線の実線 2 本と記号、なければ点線。 */
export function linkEls(k: LevelLink): SVGElement[] {
  const p = k.part;
  if (!p) return [s('path', { class: 'lv-link', d: `M${k.fromX} ${k.y1} H${k.x} V${k.y2} H${k.toX}` })];
  const down = k.y2 > k.y1;
  const near = down ? p.y - p.half : p.y + p.half; // 左の段の側の本体の端
  const far = down ? p.y + p.half : p.y - p.half;
  return [
    s('path', { class: 'lv-wire', d: `M${k.fromX} ${k.y1} H${k.x} V${near}` }),
    s('path', { class: 'lv-wire', d: `M${k.x} ${far} V${k.y2} H${k.toX}` }),
    partEl(p),
  ];
}
