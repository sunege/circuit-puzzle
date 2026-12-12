// 操作できない小さな回路図(T143)。想定解の図・単元の図で使う。
import { namedPointLabels, stageMarkers } from '../stages/types';
import type { BoardState } from '../board/model';
import type { StageDef } from '../stages/types';
import { contentBounds } from './board/geometry';
import { renderBoard } from './board/render';
import { s } from './board/svg';

/** `board` を盤と同じ見た目で描く。表示範囲は回路の範囲。箱の中は見せない(T106)。 */
export function staticBoardSvg(stage: StageDef, board: BoardState, label: string): SVGSVGElement {
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const svg = s('svg', { class: 'board-svg static-board', role: 'img', 'aria-label': label });
  renderBoard(svg, board, stageMarkers(stage), view, undefined, undefined, undefined, stage.blackBox, namedPointLabels(stage));
  const r = contentBounds(board, stageMarkers(stage), view.cols, view.rows);
  svg.setAttribute('viewBox', `${r.x} ${r.y} ${r.w} ${r.h}`);
  svg.style.aspectRatio = `${r.w} / ${r.h}`;
  return svg;
}
