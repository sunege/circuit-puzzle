// ブロック線図の配置(ゲート 71)。DOM を使わない。描くのは ui/learnBlocks.ts。
import type { BlocksFigure } from './types';

export const BLOCK_FONT = 14; // 箱の中の字
export const BLOCK_SMALL = 12; // 箱の下・矢印の上の字
const BOX_H = 40;
const BOX_MIN_W = 64;
const BOX_PAD = 12; // 箱の中の字の左右
const ARROW_MIN = 40;
const ARROW_PAD = 8; // 矢印の上の字の左右
const MARGIN = 4;
const TOP = 22; // 矢印の上の字の段
const BOTTOM = 22; // 箱の下の字の段
const INPUT = 40; // 上から入る矢印と字の段

/** 字の幅の目安(全角は 1 字 = font、半角は 0.6 font) */
export function textWidth(text: string, font: number): number {
  let w = 0;
  for (const ch of text) w += (ch.codePointAt(0) ?? 0) > 0x2e7f ? font : font * 0.6;
  return w;
}

export interface BlockBox {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sub?: string;
  input?: string; // 箱の上の端まで下りる矢印の名前
}
export interface BlockArrow {
  x1: number;
  x2: number;
  y: number;
  label: string; // '' なら出さない
}
export interface BlocksLayout {
  width: number;
  height: number;
  boxes: BlockBox[];
  arrows: BlockArrow[]; // blocks.length + 1 本(入る矢印・間・出る矢印)
}

/** 左から 入る矢印・箱・矢印・…・箱・出る矢印 と並べる。 */
export function blocksLayout(fig: BlocksFigure): BlocksLayout {
  const signals = fig.signals ?? fig.blocks.map(() => '').concat('');
  const boxY = fig.blocks.some((b) => b.input) ? INPUT : TOP;
  const midY = boxY + BOX_H / 2;
  const boxes: BlockBox[] = [];
  const arrows: BlockArrow[] = [];
  let x = MARGIN;
  const arrow = (label: string): void => {
    const len = Math.max(ARROW_MIN, textWidth(label, BLOCK_SMALL) + ARROW_PAD * 2);
    arrows.push({ x1: x, x2: x + len, y: midY, label });
    x += len;
  };
  fig.blocks.forEach((b, i) => {
    arrow(signals[i] ?? '');
    const w = Math.max(BOX_MIN_W, textWidth(b.label, BLOCK_FONT) + BOX_PAD * 2, b.sub ? textWidth(b.sub, BLOCK_SMALL) + 4 : 0, b.input ? textWidth(b.input, BLOCK_SMALL) + 4 : 0);
    boxes.push({ x, y: boxY, w, h: BOX_H, label: b.label, ...(b.sub ? { sub: b.sub } : {}), ...(b.input ? { input: b.input } : {}) });
    x += w;
  });
  arrow(signals[fig.blocks.length] ?? '');
  const hasSub = fig.blocks.some((b) => b.sub);
  return { width: x + MARGIN, height: boxY + BOX_H + (hasSub ? BOTTOM : MARGIN), boxes, arrows };
}

/** 読み上げ「入力 → ×10 → ×2 → 出力」 */
export function blocksLabel(fig: BlocksFigure): string {
  const sig = fig.signals ?? [];
  const parts: string[] = [];
  fig.blocks.forEach((b, i) => {
    if (sig[i]) parts.push(sig[i]!);
    const name = b.sub ? `${b.label}(${b.sub})` : b.label;
    parts.push(b.input ? `${name}(もう 1 つの入力 ${b.input})` : name);
  });
  const last = sig[fig.blocks.length];
  if (last) parts.push(last);
  return `ブロック線図: ${parts.join(' → ')}`;
}
