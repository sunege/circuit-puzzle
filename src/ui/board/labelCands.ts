// 部品の値の文字の置き場所の候補(labels.ts から切り出し。T183)。純粋。
import { isLatchType } from '../../board/latches';
import { shortSourceTexts } from '../format';
import { isFourCorner, rotatePx } from './geometry';
import type { LabelPlacement, Rect } from './labels';
import type { PlacedPart } from '../../board/model';

/** 複数行の文字の行の間隔(px) */
export const LINE_H = 15;

const CHAR_W = 7.6; // 13px の太字 1 文字ぶんの目安(半角)
const WIDE_CHAR_W = 13; // 全角(かな・漢字・全角記号)
const LABEL_H = 16;
/** 文字の大きさの目安(複数行は \n で区切る)。 */
export function labelSize(text: string): { w: number; h: number } {
  const lines = text.split('\n');
  const width = (line: string): number =>
    [...line].reduce((sum, ch) => sum + ((ch.codePointAt(0) ?? 0) >= 0x2e80 ? WIDE_CHAR_W : CHAR_W), 0);
  return { w: Math.max(...lines.map(width)), h: LABEL_H + (lines.length - 1) * LINE_H };
}

/** 文字の長方形。off は記号の中央からのずらし(横にずらすときは x の向きだけ使い、記号から gap 離す)。 */
function labelRect(mid: { x: number; y: number }, off: [number, number], size: { w: number; h: number }, gap: number): Rect {
  const [dx, dy] = off;
  const { w, h } = size;
  if (Math.abs(dx) > Math.abs(dy)) {
    const x0 = dx > 0 ? mid.x + gap : mid.x - gap - w;
    return { x0, y0: mid.y - h / 2, x1: x0 + w, y1: mid.y + h / 2 };
  }
  return { x0: mid.x - w / 2, y0: mid.y + dy - h / 2, x1: mid.x + w / 2, y1: mid.y + dy + h / 2 };
}

/** 文字の長方形から置き場所(anchor つき)を作る。(x, y) は全行の縦の中央。 */
function placementOf(rect: Rect, anchor: LabelPlacement['anchor'], text: string): LabelPlacement {
  const x = anchor === 'start' ? rect.x0 : anchor === 'end' ? rect.x1 : (rect.x0 + rect.x1) / 2;
  return { x, y: (rect.y0 + rect.y1) / 2, anchor, text };
}

/** 信号源の文字は、種類と大きさの間(1 行目の最初の空白)で改行した 2 行(3 行)版を作る。分けられなければ null。`label` で置き換えた文字は 1 行のまま(分けない)。 */
function splitText(part: PlacedPart, text: string): string | null {
  if (part.type !== 'acSource' || part.label !== undefined) return null;
  const i = text.indexOf(' ');
  return i < 0 ? null : `${text.slice(0, i)}\n${text.slice(i + 1)}`;
}

export interface LabelCand {
  rect: Rect;
  placement: LabelPlacement;
  sign: number; // 鍵の印の側を決めるための符号(局所 y。-1 が「上」)
}


/** 部品の局所座標の中央 mid・原点 (ox, oy)・丸い記号か(round)から、文字 text の置き場所の候補(優先順)を作る。 */
export function labelCands(part: PlacedPart, text: string, at: { ox: number; oy: number; mid: { x: number; y: number }; round: boolean; tag?: string }): LabelCand[] {
  const { ox, oy, mid, round, tag } = at;
  const tall = part.type === 'keyboard' || part.type === 'tracer' || part.type === 'pen'; // 鍵盤(T283)・トレーサー(T292)は高さ 96 の箱
  const xf = isFourCorner(part.type); // トランス(T189)・ラッチ(T382)は高さ 2 マスの記号の上下(縦向きなら左右)に置く
  const latch = isLatchType(part.type); // 箱が ±56 まであるので、トランスより離す
  const gap = latch ? 62 : xf ? 48 : tall ? 58 : round ? 24 : 20; // 鍵盤(T283)は高さ 96 の箱なので、縦向きの横置きも箱の外に出す
  const texts = part.type === 'speaker' ? [`スピーカー ${text}`, text] : [text]; // スピーカーは広ければ名前つき、狭ければ「8 Ω」だけ(T194)
  const split = splitText(part, text);
  if (split) texts.push(split);
  if (part.type === 'acSource' && part.params && part.label === undefined && !part.fixed) texts.push(...shortSourceTexts(part.params)); // 実験室の信号源だけ。ビット列・合成波は、狭ければ短い版(面の固定の信号源は、値を省かない)
  // 信号源の名札(T276): 名前を 1 行目の頭に付ける(「X: 交流 ±5 V・10 Hz」)
  if (tag) texts.forEach((t, i) => (texts[i] = `${tag}: ${t}`));
  const cands: LabelCand[] = [];
  // 1・2. 記号の両側(1 行の版、続いて分けた版・短い版)
  for (const t of texts) {
    const size = labelSize(t);
    const dist = (latch ? 68 : xf ? 54 : tall ? 58 : part.type === 'delay' ? 46 : round ? 28 : part.type === 'varcap' ? 27 : 22) + (size.h - LABEL_H) / 2; // 可変コンデンサは斜めの矢印を避ける
    // 可変抵抗は中点 w(局所 y = −40)の側に文字を置かない
    const sides = part.type === 'pot' ? [dist] : [-dist, dist];
    for (const ly of sides) {
      const off = rotatePx(0, ly, part.rot);
      const rect = labelRect(mid, off, size, gap);
      const [dx, dy] = off;
      const side = Math.abs(dx) > Math.abs(dy);
      const placement: LabelPlacement = side
        ? { x: mid.x + Math.sign(dx) * gap, y: mid.y, anchor: dx > 0 ? 'start' : 'end', text: t }
        : { x: mid.x, y: mid.y + dy, anchor: 'middle', text: t };
      cands.push({ rect, placement, sign: Math.sign(ly) });
    }
  }
  // 3. 軸の向きの外側(端子の先)。いちばん小さくなる版の文字を使う
  const last = texts[texts.length - 1];
  const size = labelSize(last);
  for (const lx of [0, xf ? 120 : 80]) {
    const [ex, ey] = rotatePx(lx, 0, part.rot);
    const [ax, ay] = rotatePx(lx === 0 ? -1 : 1, 0, part.rot);
    const e = { x: ox + ex, y: oy + ey };
    if (Math.abs(ax) > Math.abs(ay)) {
      const x0 = ax > 0 ? e.x + 14 : e.x - 14 - size.w;
      const rect = { x0, y0: e.y - size.h / 2, x1: x0 + size.w, y1: e.y + size.h / 2 };
      cands.push({ rect, placement: placementOf(rect, ax > 0 ? 'start' : 'end', last), sign: -1 });
    } else {
      const y0 = ay > 0 ? e.y + 14 : e.y - 14 - size.h;
      const rect = { x0: e.x - size.w / 2, y0, x1: e.x + size.w / 2, y1: y0 + size.h };
      cands.push({ rect, placement: placementOf(rect, 'middle', last), sign: -1 });
    }
  }
  // 4. どこもふさがっているときの逃げ場: 記号の両側を少しずつ遠ざけた位置(部品や配線の列を越える)
  const far = labelSize(texts[texts.length - 1]);
  for (let k = 1; k <= 6; k++) {
    for (const sg of part.type === 'pot' ? [1] : [-1, 1]) {
      const ly = sg * ((latch ? 68 : xf ? 54 : tall ? 58 : part.type === 'delay' ? 46 : round ? 28 : 22) + (far.h - LABEL_H) / 2 + k * 20);
      const off = rotatePx(0, ly, part.rot);
      const rect = labelRect(mid, off, far, gap);
      const [dx, dy] = off;
      const placement: LabelPlacement =
        Math.abs(dx) > Math.abs(dy)
          ? { x: mid.x + Math.sign(dx) * gap, y: mid.y, anchor: dx > 0 ? 'start' : 'end', text: texts[texts.length - 1] }
          : { x: mid.x, y: mid.y + dy, anchor: 'middle', text: texts[texts.length - 1] };
      cands.push({ rect, placement, sign: sg });
    }
  }
  return cands;
}
