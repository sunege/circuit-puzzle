import { EMPTY_BOARD } from '../../board/model';
import { getStage } from '../../stages';
import { h } from '../dom';
import { boardBounds } from '../board/geometry';
import { renderBoard } from '../board/render';
import { s } from '../board/svg';
import { createViewport } from '../board/viewport';
import { gotoStageSelect } from '../state';
import type { MountScreen } from '../state';

export const mountPlay: MountScreen = (root, store) => {
  const play = store.getState().play;
  if (!play) return () => {};
  const stage = getStage(play.stageId);

  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '一覧へ戻る' }, '←');
  back.addEventListener('click', () => gotoStageSelect(store));

  // 元に戻す・やり直す・全消去は T12 でつなぐ
  const undo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '元に戻す' }, '↶');
  const redo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'やり直す' }, '↷');
  const clear = h('button', { class: 'btn', type: 'button' }, '全消去');

  const header = h(
    'header',
    { class: 'header' },
    back,
    h('h1', { class: 'header-title' }, `面 ${stage.id} ${stage.title}`),
    undo,
    redo,
    clear,
  );

  const goal = h('p', { class: 'goal' }, stage.goal);
  const svg = s('svg', { class: 'board-svg', role: 'img', 'aria-label': '回路の盤面' });
  const fit = h('button', { class: 'btn board-fit', type: 'button', 'aria-label': '盤面全体を表示' }, '全体表示');
  const board = h('div', { class: 'board-area' }, svg, fit);

  // グラフは T13 で描く。ここでは折りたたみの枠だけ
  const graphBody = h('div', { class: 'graph-body' }, h('span', { class: 'placeholder' }, 'グラフ'));
  const toggle = h('button', { class: 'graph-toggle', type: 'button', 'aria-expanded': 'true' }, 'グラフを隠す');
  const graph = h('section', { class: 'graph-area' }, toggle, graphBody);
  let open = true;
  toggle.addEventListener('click', () => {
    open = !open;
    graph.classList.toggle('collapsed', !open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'グラフを隠す' : 'グラフを見る';
  });

  // 部品は T11 で並べる
  const tray = h('footer', { class: 'tray' }, h('span', { class: 'placeholder' }, '部品トレイ'));

  const screen = h('div', { class: 'screen play' }, header, goal, board, graph, tray);
  root.append(screen);

  // 盤面の描画。サイズが決まってから(DOM に載せてから)ビューポートを作る
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const draw = (): void =>
    renderBoard(svg, store.getState().play?.history.present ?? EMPTY_BOARD, stage.markers, view);
  draw();
  const viewport = createViewport(svg, boardBounds(view.cols, view.rows));
  fit.addEventListener('click', () => viewport.fit());
  const unsubscribe = store.subscribe((state, prev) => {
    if (state.play?.history.present !== prev.play?.history.present) draw();
  });

  return () => {
    unsubscribe();
    viewport.destroy();
    screen.remove();
  };
};
