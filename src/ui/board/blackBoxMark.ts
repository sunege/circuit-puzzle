// ブラックボックスの見せ方(T106): 灰色の角の丸い長方形に「?」、端子の点に ● と番号。中身は描かない。
import { inBoxRect } from '../../board/blackBox';
import type { BoxArea } from '../../board/blackBox';
import type { BoardState } from '../../board/model';
import { blackBoxParts, blackBoxWires } from '../../stages/blackBox';
import type { BlackBoxDef } from '../../stages/blackBox';
import { CELL } from './geometry';
import { s } from './svg';

/** テスターで箱の中を押したときの知らせ。 */
export const BOX_HIDDEN = '中は見えません';

/** 箱の枠が格子点からはみ出す幅(ワールド px)。 */
const PAD = CELL * 0.35;

/** 箱の枠(ワールド px)。 */
export function boxFrame(box: BoxArea): { x0: number; y0: number; x1: number; y1: number } {
  return { x0: box.x * CELL - PAD, y0: box.y * CELL - PAD, x1: (box.x + box.w - 1) * CELL + PAD, y1: (box.y + box.h - 1) * CELL + PAD };
}

/** ワールド座標 (wx, wy) が箱の枠の中か(テスターの「中は見えません」)。 */
export function boxHiddenAt(box: BoxArea | undefined, wx: number, wy: number): boolean {
  if (!box) return false;
  const f = boxFrame(box);
  return wx >= f.x0 && wx <= f.x1 && wy >= f.y0 && wy <= f.y1;
}

/** 盤の印(浮いた端点・つながっていない端子・接続点)を決めるための、箱の中身を足した盤面。 */
export function withBoxContents(board: BoardState, box: BlackBoxDef): BoardState {
  return { ...board, parts: [...board.parts, ...blackBoxParts(box)], wires: [...board.wires, ...blackBoxWires(box)] };
}

/** 箱の印は箱の中に出さない(端子の ● は箱が描く)。 */
export const outsideBox = (box: BoxArea | undefined, p: { x: number; y: number }): boolean => !box || !inBoxRect(box, p);

/** 箱の本体(配線・部品より下に置く)。 */
export function renderBlackBox(box: BoxArea): SVGElement[] {
  const f = boxFrame(box);
  const cx = (f.x0 + f.x1) / 2;
  const cy = (f.y0 + f.y1) / 2;
  return [
    s(
      'g',
      { class: 'blackbox', 'aria-label': '中の見えない箱' },
      s('rect', { x: f.x0, y: f.y0, width: f.x1 - f.x0, height: f.y1 - f.y0, rx: 14, class: 'blackbox-body' }),
      s('text', { x: cx, y: cy + 14, 'text-anchor': 'middle', class: 'blackbox-q' }, '?'),
    ),
  ];
}

/** 端子の ● と番号(配線より上に置く)。番号は箱の内側、端子から中心へ寄せた位置。 */
export function renderBoxTerminals(box: BoxArea): SVGElement[] {
  const cy = (box.y + (box.h - 1) / 2) * CELL;
  return box.terminals.map((t, i) => {
    const x = t.x * CELL;
    const y = t.y * CELL;
    const left = t.x === box.x;
    const right = t.x === box.x + box.w - 1;
    // 縦の縁なら横へ、横の縁なら縦へ寄せる
    const dx = left ? 16 : right ? -16 : 0;
    const dy = left || right ? 0 : y < cy ? 18 : -14;
    return s(
      'g',
      { class: 'blackbox-term', 'data-box-terminal': String(i + 1) },
      s('circle', { cx: x, cy: y, r: 6 }),
      s('text', { x: x + dx, y: y + dy + 5, 'text-anchor': 'middle', class: 'blackbox-no' }, String(i + 1)),
    );
  });
}
