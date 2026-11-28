import { stageMarkers, withStageFixtures } from '../../stages/types';
import type { BoardState } from '../../board/model';
import { boardCost } from '../../stages/cost';
import { displayNo } from '../../stages/worlds';
import type { StageDef } from '../../stages/types';
import { contentBounds } from '../board/geometry';
import { renderBoard } from '../board/render';
import { s } from '../board/svg';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';

/** 「想定解 15 コイン / あなた 20 コイン」。 */
export function costComparison(referenceCost: number, playerCost: number): string {
  return `想定解 ${referenceCost} コイン / あなた ${playerCost} コイン`;
}

/** コインの比べ方の一言(同じ・少ない・多い)。 */
export function costVerdict(referenceCost: number, playerCost: number): string {
  if (playerCost < referenceCost) return '想定解より安く作れました';
  if (playerCost === referenceCost) return '想定解と同じコストです';
  return `想定解より ${playerCost - referenceCost} コイン多くかかっています`;
}

/** 想定解の回路図(固定部品込み)を、操作できない小さな SVG に描く。表示範囲は回路の範囲。 */
export function createReferenceSvg(stage: StageDef): SVGSVGElement {
  const board = withStageFixtures(stage, stage.reference);
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const svg = s('svg', { class: 'board-svg reference-svg', role: 'img', 'aria-label': `面 ${displayNo(stage.id)} の想定解の回路図` });
  renderBoard(svg, board, stageMarkers(stage), view, undefined, undefined, undefined, stage.blackBox); // 箱の中は見せない(T106)
  const r = contentBounds(board, stageMarkers(stage), view.cols, view.rows);
  svg.setAttribute('viewBox', `${r.x} ${r.y} ${r.w} ${r.h}`);
  svg.style.aspectRatio = `${r.w} / ${r.h}`;
  return svg;
}

export interface ReferenceOptions {
  stage: StageDef;
  /** クリアしたときのプレイヤーの盤面。 */
  board: BoardState;
  /** 「結果にもどる」。 */
  onBack(): void;
}

/** 想定解の回路図と、コインの比較を出すシート。クリア済みの面の結果から開く。 */
export function showReference(host: HTMLElement, opts: ReferenceOptions): Sheet {
  const { stage } = opts;
  const refCost = boardCost(withStageFixtures(stage, stage.reference)); // 交換した固定部品を数える(T104)
  const myCost = boardCost(opts.board);
  return openSheet(host, {
    title: '想定解',
    className: 'reference',
    body: [
      h('div', { class: 'reference-figure' }, createReferenceSvg(stage)),
      h('p', { class: 'reference-cost' }, costComparison(refCost, myCost)),
      h('p', { class: 'reference-verdict' }, costVerdict(refCost, myCost)),
      h('p', { class: 'reference-name' }, '『', h('strong', {}, stage.circuitName), '』'),
    ],
    actions: [{ label: '結果にもどる', primary: true, onClick: opts.onBack }],
  });
}
