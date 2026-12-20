import { withStageFixtures } from '../../stages/types';
import type { BoardState } from '../../board/model';
import { boardCost } from '../../stages/cost';
import { displayNo } from '../../stages/worlds';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { staticBoardSvg } from '../staticBoard';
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
  const svg = staticBoardSvg(stage, withStageFixtures(stage, stage.reference), `ステージ ${displayNo(stage.id)} の想定解の回路図`);
  svg.classList.add('reference-svg');
  return svg;
}

export interface ReferenceOptions {
  stage: StageDef;
  /** クリアしたときのプレイヤーの盤面。なければコストを比べない。 */
  board: BoardState | null;
  /** 「結果にもどる」。 */
  onBack(): void;
  /** 戻るボタンの文言(省略は「結果にもどる」。単元の面は「ボードにもどる」)。 */
  backLabel?: string;
}

/** 想定解の回路図と、コインの比較を出すシート。解説のない面(自作の問題の結果・単元の面の合格の帯)から開く。 */
export function showReference(host: HTMLElement, opts: ReferenceOptions): Sheet {
  const { stage } = opts;
  const refCost = boardCost(withStageFixtures(stage, stage.reference)); // 交換した固定部品を数える(T104)
  const myCost = opts.board ? boardCost(opts.board) : null;
  return openSheet(host, {
    title: '想定解',
    className: 'reference',
    body: [
      h('div', { class: 'reference-figure' }, createReferenceSvg(stage)),
      ...(myCost === null ? [] : [h('p', { class: 'reference-cost' }, costComparison(refCost, myCost)), h('p', { class: 'reference-verdict' }, costVerdict(refCost, myCost))]),
      h('p', { class: 'reference-name' }, '『', h('strong', {}, stage.circuitName), '』'),
    ],
    actions: [{ label: opts.backLabel ?? '結果にもどる', primary: true, onClick: opts.onBack }],
  });
}
