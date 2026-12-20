// 開発用の、解説を書くための道具(T344)。main.ts が開発時だけ動的に読む(本番のビルドには入らない)。
import { allExplains, loadAllExplains } from '../learn/explain';
import type { ExplainCard, ExplainDef } from '../learn/explain';
import type { LessonFigure } from '../learn/types';
import { getStage } from '../stages';
import { displayNo } from '../stages/worlds';
import { WORLDS } from '../stages/worlds';
import { h } from './dom';
import { sheetDock } from './layout';
import { figureEl } from './screens/learnFigure';
import { blockEl, inline } from './screens/learnText';

import { explainTry as explainTryNow } from '../learn/explainTry';
import type { ExplainChange, ExplainTryResult } from '../learn/explainTry';

/** 想定解を変えて測る(全ワールドの解説を読んでから)。 */
export async function explainTry(stageId: number, change?: ExplainChange): Promise<ExplainTryResult> {
  await loadAllExplains();
  return explainTryNow(stageId, change);
}

interface Page {
  worldId: number;
  el: HTMLElement;
}
let page: Page | null = null;

type Draw = () => void;

/** 図の場所。計算に時間がかかるので、あとから 1 枚ずつ描く。描けない図は理由を出す。 */
function figureSlot(figure: LessonFigure, queue: Draw[]): HTMLElement {
  const el = h('div', { class: 'explain-figure' }, h('p', { class: 'explain-wait' }, '計算中…'));
  queue.push(() => {
    const fig = figureEl(figure);
    el.replaceChildren(...(fig ? [fig] : []));
  });
  return el;
}

/** 1 枚のカード。見比べは全部の選択肢を縦に並べる。中身のクラスは本物のシート(explainSheet.ts)と同じ。 */
function cardEl(card: ExplainCard, n: string, queue: Draw[]): HTMLElement {
  const compare = (card.compare ?? []).flatMap((c) => [
    h('div', { class: 'learn-tweak-options' }, h('span', { class: 'learn-tweak-option', 'aria-pressed': 'true' }, c.label)),
    figureSlot(c.figure, queue),
    h('p', {}, ...inline(c.note)),
    ...(c.body ?? []).map(blockEl),
  ]);
  const box = h(
    'div',
    { class: 'sheet explain' },
    h(
      'div',
      { class: 'explain-body' },
      h('div', { class: 'learn-card' }, h('h3', { class: 'learn-card-title' }, `${n} ${card.title}`), card.figure ? figureSlot(card.figure, queue) : null, ...compare, ...card.body.map(blockEl)),
    ),
  );
  // シートは画面の高さで切って中をスクロールする。ここでは全部を見せる
  box.style.maxHeight = 'none';
  box.style.flex = 'none';
  box.style.borderRadius = 'var(--radius)';
  return box;
}

function stageEls(def: ExplainDef, queue: Draw[]): HTMLElement[] {
  const head = h('div', {}, h('h2', {}, `id ${def.stage}(ステージ ${displayNo(def.stage)})${getStage(def.stage).circuitName}`), h('p', {}, ...inline(def.summary)));
  head.dataset.stage = String(def.stage);
  head.style.padding = '16px 16px 0';
  return [head, ...def.cards.map((c, i) => cardEl(c, `${i + 1} / ${def.cards.length}`, queue))];
}

async function drawAll(el: HTMLElement, queue: readonly Draw[]): Promise<string> {
  let failed = 0;
  for (const draw of queue) {
    await new Promise((r) => setTimeout(r)); // 画面を止めない
    if (!el.isConnected) return '閉じました';
    try {
      draw();
    } catch (e) {
      failed++;
      console.error('__cp.explainPage: 図を描けません', e);
    }
  }
  return `図 ${queue.length} 枚${failed > 0 ? `(うち ${failed} 枚は描けません)` : ''}`;
}

function close(): void {
  page?.el.remove();
  page = null;
}

/** そのワールドの解説の全カードを、本物のシートと同じ幅で縦に並べて重ねる。同じワールドでもう一度呼ぶと閉じる。描き終えたら図の数を返す。 */
export async function explainPage(worldId: number): Promise<string> {
  await loadAllExplains();
  const same = page?.worldId === worldId;
  close();
  if (same) return '閉じました';
  const world = WORLDS.find((w) => w.id === worldId);
  const defs = allExplains().filter((d) => world?.stages.includes(d.stage));
  if (defs.length === 0) return `ワールド ${worldId} の解説はありません`;

  const queue: Draw[] = [];
  const closeButton = h('button', { class: 'btn', type: 'button' }, '閉じる');
  closeButton.addEventListener('click', close);
  const list = h('div', {}, closeButton, ...defs.flatMap((d) => stageEls(d, queue)));
  Object.assign(list.style, { display: 'flex', flexDirection: 'column', gap: '12px', margin: '0 auto', maxWidth: 'var(--col-width)' });
  const el = h('div', { role: 'dialog', 'aria-label': `ワールド ${worldId} の解説` }, list);
  Object.assign(el.style, { position: 'fixed', inset: '0', zIndex: '100', overflowY: 'auto', background: 'var(--bg)', color: 'var(--text)' });
  // 広い画面のプレイ画面では、シートは右の列の幅になる(dockOverlay)
  const screen = document.querySelector<HTMLElement>('.screen');
  const dock = screen ? sheetDock(screen) : null;
  if (dock) {
    list.style.maxWidth = 'none';
    list.style.width = `${dock.getBoundingClientRect().width}px`;
  }
  document.body.append(el);
  page = { worldId, el };
  return drawAll(el, queue);
}
