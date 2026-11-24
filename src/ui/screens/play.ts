import { canRedo, canUndo } from '../../board/history';
import { EMPTY_BOARD } from '../../board/model';
import type { BoardState } from '../../board/model';
import { getStage } from '../../stages';
import { h } from '../dom';
import { boardBounds } from '../board/geometry';
import { createBoardInteraction } from '../board/interaction';
import { renderBoard } from '../board/render';
import { s } from '../board/svg';
import { createViewport } from '../board/viewport';
import { confirmDialog } from '../dialog';
import { clearAll, gotoStageSelect, redoBoard, undoBoard } from '../state';
import type { MountScreen } from '../state';
import { mountTray } from '../tray';

export const mountPlay: MountScreen = (root, store) => {
  const play = store.getState().play;
  if (!play) return () => {};
  const stage = getStage(play.stageId);

  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '一覧へ戻る' }, '←');
  back.addEventListener('click', () => gotoStageSelect(store));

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

  const trayEl = h('footer', { class: 'tray' });

  const screen = h('div', { class: 'screen play' }, header, goal, board, graph, trayEl);
  root.append(screen);

  // 盤面の描画。サイズが決まってから(DOM に載せてから)ビューポートを作る
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const draw = (b: BoardState): void => renderBoard(svg, b, stage.markers, view);
  draw(store.getState().play?.history.present ?? EMPTY_BOARD);
  const viewport = createViewport(svg, boardBounds(view.cols, view.rows));
  fit.addEventListener('click', () => viewport.fit());

  // 編集用のハンドラは viewport より後に登録する(2 本指の操作を先に viewport が受けるため)
  let tray: ReturnType<typeof mountTray> | null = null;
  const interaction = createBoardInteraction({
    svg,
    host: board,
    store,
    stage,
    viewport,
    draw,
    onArmedChange: () => tray?.update(),
  });
  tray = mountTray(trayEl, stage, () => store.getState().play?.history.present ?? EMPTY_BOARD, interaction);

  // 元に戻す・やり直す・全消去
  const syncHistoryButtons = (): void => {
    const history = store.getState().play?.history;
    undo.disabled = !history || !canUndo(history);
    redo.disabled = !history || !canRedo(history);
  };
  syncHistoryButtons();
  undo.addEventListener('click', () => undoBoard(store));
  redo.addEventListener('click', () => redoBoard(store));
  let confirming = false;
  clear.addEventListener('click', () => {
    if (confirming) return;
    confirming = true;
    void confirmDialog(screen, '固定部品以外をすべて消します。元に戻すで復元できます。', '全消去')
      .then((ok) => {
        if (ok) clearAll(store);
      })
      .finally(() => {
        confirming = false;
      });
  });

  // Ctrl/⌘+Z で元に戻す、Ctrl/⌘+Shift+Z(または Ctrl+Y)でやり直す
  const onKey = (e: KeyboardEvent): void => {
    if (confirming || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const key = e.key.toLowerCase();
    if (key === 'z') {
      e.preventDefault();
      if (e.shiftKey) redoBoard(store);
      else undoBoard(store);
    } else if (key === 'y') {
      e.preventDefault();
      redoBoard(store);
    }
  };
  window.addEventListener('keydown', onKey);

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.play?.history === prev.play?.history) return;
    syncHistoryButtons();
    if (state.play?.history.present === prev.play?.history.present) return;
    interaction.render();
    tray?.update();
  });

  return () => {
    window.removeEventListener('keydown', onKey);
    unsubscribe();
    interaction.destroy();
    tray?.destroy();
    viewport.destroy();
    screen.remove();
  };
};
