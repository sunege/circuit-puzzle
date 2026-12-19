// 操作できない小さな回路図(T143)。想定解の図・単元の図で使う。
import { withoutBlackBox } from '../stages/blackBox';
import { namedPointLabels, stageMarkers } from '../stages/types';
import type { BoardState, GridPoint, Marker } from '../board/model';
import { inArea } from '../learn/figure';
import type { FigureCrop } from '../learn/figure';
import type { StageDef } from '../stages/types';
import { CELL, contentBounds } from './board/geometry';
import { junctionDot } from './board/junction';
import { renderCrossings } from './board/crossings';
import { renderBoard } from './board/render';
import type { SwitchAt } from './board/render';
import { s } from './board/svg';

/** 範囲の外へ続く線の長さ(マス)。 */
const CUT_LEN = 0.45;

/**
 * 切り取った図の仕上げ: 端で切ったせいで変わる印を、回路全体でのつながりに合わせる
 * (「つながっていない」印と、通り過ぎるだけの端の丸を消し、接続の●と十字の切れ目を描き直す)。外へ続く所には短い破線を足す。
 */
function markCuts(svg: SVGSVGElement, whole: BoardState, markers: Marker[], crop: FigureCrop): void {
  const at = (p: GridPoint): string => `${p.x * CELL},${p.y * CELL}`;
  const removeAt = (selector: string, points: readonly GridPoint[]): void => {
    const set = new Set(points.map(at));
    for (const el of Array.from(svg.querySelectorAll(selector))) if (set.has(`${el.getAttribute('cx')},${el.getAttribute('cy')}`)) el.remove();
  };
  removeAt('.wire-end.floating, .terminal-open', crop.joined);
  removeAt('.wire-end', crop.passing);
  for (const el of Array.from(svg.querySelectorAll('.junction, .wire-gaps'))) el.remove();

  const stubs = crop.cuts.map((c) => s('line', { class: 'fig-cut', x1: c.x * CELL, y1: c.y * CELL, x2: (c.x + c.dx * CUT_LEN) * CELL, y2: (c.y + c.dy * CUT_LEN) * CELL }));
  const firstPart = svg.querySelector('.part');
  if (firstPart) firstPart.before(...stubs);
  else svg.append(...stubs);

  const top = [...renderCrossings(withoutBlackBox(whole), markers, (p) => inArea(crop.area, p)), ...crop.junctions.map(junctionDot)];
  const firstMark = svg.querySelector('.marker');
  if (firstMark) firstMark.before(...top);
  else svg.append(...top);
}

/** `board` を盤と同じ見た目で描く。表示範囲は回路の範囲。箱の中は見せない(T106)。`crop` があれば、その範囲だけ(T344)。`switchAt` はスイッチの向き(省くと開・a)。 */
export function staticBoardSvg(stage: StageDef, board: BoardState, label: string, crop: FigureCrop | null = null, switchAt?: SwitchAt): SVGSVGElement {
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const svg = s('svg', { class: 'board-svg static-board', role: 'img', 'aria-label': label });
  const shown = crop?.board ?? board;
  const markers = crop?.markers ?? stageMarkers(stage);
  renderBoard(svg, shown, markers, view, undefined, switchAt, undefined, crop && !crop.box ? undefined : stage.blackBox, namedPointLabels(stage));
  if (crop) markCuts(svg, board, stageMarkers(stage), crop);
  const r = contentBounds(shown, markers, view.cols, view.rows);
  svg.setAttribute('viewBox', `${r.x} ${r.y} ${r.w} ${r.h}`);
  svg.style.aspectRatio = `${r.w} / ${r.h}`;
  return svg;
}
