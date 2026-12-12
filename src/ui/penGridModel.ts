// お絵かきペンの方眼(T298)の座標。格子点(−5〜5・上が +Y)と画面の座標(viewBox の px。上が 0)の変換。純粋。
import { PEN_GRID } from '../board/pen';

/** 点の間(px)。スマホ幅 375 px でも 24 px 以上になる */
export const PEN_CELL = 28;
/** 端の余白(px) */
export const PEN_MARGIN = 16;
/** 方眼の viewBox の一辺(px) */
export const PEN_SIZE = PEN_MARGIN * 2 + PEN_CELL * PEN_GRID * 2;

export const gridToScreen = (x: number, y: number): [number, number] => [PEN_MARGIN + (x + PEN_GRID) * PEN_CELL, PEN_MARGIN + (PEN_GRID - y) * PEN_CELL];

const clampGrid = (n: number): number => Math.max(-PEN_GRID, Math.min(PEN_GRID, n));

/** 画面の座標に一番近い格子点(当たりは点の間の半分の範囲。外側は端の点にまとめる) */
export function screenToGrid(px: number, py: number): [number, number] {
  const x = clampGrid(Math.round((px - PEN_MARGIN) / PEN_CELL) - PEN_GRID);
  const y = clampGrid(PEN_GRID - Math.round((py - PEN_MARGIN) / PEN_CELL));
  return [x + 0, y + 0]; // −0 を 0 にする
}
