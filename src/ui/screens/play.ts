import { canRedo, canUndo } from '../../board/history';
import { EMPTY_BOARD } from '../../board/model';
import type { BoardState } from '../../board/model';
import { allStages, getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import type { Evaluation } from '../../stages/evaluate';
import { getTarget } from '../../stages/target';
import { h } from '../dom';
import { boardBounds } from '../board/geometry';
import { createBoardInteraction } from '../board/interaction';
import { renderBoard } from '../board/render';
import { s } from '../board/svg';
import { createViewport } from '../board/viewport';
import { confirmDialog } from '../dialog';
import { renderGraph } from '../graph';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { clearAll, gotoStage, gotoStageSelect, redoBoard, undoBoard } from '../state';
import type { MountScreen } from '../state';
import { mountTray } from '../tray';
import { showResult } from './result';

export const mountPlay: MountScreen = (root, store) => {
  const play = store.getState().play;
  if (!play) return () => {};
  const stage = getStage(play.stageId);

  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '一覧へ戻る' }, '←');
  back.addEventListener('click', () => gotoStageSelect(store));

  const undo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '元に戻す' }, '↶');
  const redo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'やり直す' }, '↷');
  const clear = h('button', { class: 'btn', type: 'button' }, '全消去');
  const hintButton = h('button', { class: 'btn', type: 'button' }, '式を見る');

  const header = h(
    'header',
    { class: 'header' },
    back,
    h('h1', { class: 'header-title' }, `面 ${stage.id} ${stage.title}`),
    undo,
    redo,
    clear,
    hintButton,
  );

  const goal = h('p', { class: 'goal' }, stage.goal);
  const svg = s('svg', { class: 'board-svg', role: 'img', 'aria-label': '回路の盤面' });
  const fit = h('button', { class: 'btn board-fit', type: 'button', 'aria-label': '盤面全体を表示' }, '全体表示');
  const shortWarning = h('div', { class: 'short-warning', role: 'alert', hidden: '' }, 'ショートしています');
  const board = h('div', { class: 'board-area' }, svg, fit, shortWarning);

  // グラフ(折りたたみ可)。誤差の表示は上の 1 行、グラフ本体は svg
  const errorEl = h('span', { class: 'graph-error' }, '誤差 —');
  const graphSvg = s('svg', { class: 'graph-svg', role: 'img', 'aria-label': '目標と出力の波形' });
  const graphBody = h('div', { class: 'graph-body' }, h('div', { class: 'graph-info' }, errorEl), graphSvg);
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

  // 重ねて出しているシート(ヒント・結果)。画面を離れるときに閉じる
  let sheet: Sheet | null = null;
  const openOverlay = (make: () => Sheet): void => {
    sheet?.close();
    const made = make();
    sheet = made;
  };
  hintButton.addEventListener('click', () =>
    openOverlay(() =>
      openSheet(screen, {
        title: 'ヒント',
        body: [h('p', { class: 'sheet-text' }, stage.hint)],
        actions: [{ label: '閉じる', primary: true, onClick: () => {} }],
      }),
    ),
  );

  // クリア: 確定した盤面で通った瞬間に結果を出す(スライダ・移動の途中の仮の盤面では出さない)
  const isLast = stage.id === Math.max(...allStages().map((x) => x.id));
  let wasPassed = false;
  const checkPassed = (b: BoardState, ev: Evaluation): void => {
    if (b !== store.getState().play?.history.present) return;
    const passed = ev.judge?.passed === true;
    const result = ev.judge;
    if (passed && !wasPassed && result) {
      openOverlay(() =>
        showResult(screen, {
          stage,
          result,
          isLast,
          onNext: () => (isLast ? gotoStageSelect(store) : gotoStage(store, stage.id + 1)),
        }),
      );
    }
    wasPassed = passed;
  };

  // 再計算: 盤面が変わるたびに評価し直す。連続操作中は 1 フレーム 1 回にまとめる
  let lastEvaluation: Evaluation | null = null;
  let evaluatedBoard: BoardState | null = null;
  let pendingBoard: BoardState | null = null;
  let frame = 0;

  const showEvaluation = (ev: Evaluation): void => {
    renderGraph(graphSvg, { stage, target: getTarget(stage), evaluation: ev });
    const result = ev.judge;
    errorEl.className = 'graph-error';
    if (!result) {
      errorEl.textContent = '誤差 —';
    } else {
      errorEl.textContent = `誤差 ${(result.error * 100).toFixed(1)}%`;
      if (result.passed) {
        errorEl.classList.add('ok');
        errorEl.textContent += '(クリア圏内)';
      }
    }
    const short = result?.short === true;
    if (short && shortWarning.hidden) {
      // 表示し直すたびに揺れが最初から始まるようにする
      shortWarning.hidden = false;
    } else if (!short) {
      shortWarning.hidden = true;
    }
  };

  const runEvaluation = (b: BoardState): void => {
    evaluatedBoard = b;
    const t0 = performance.now();
    lastEvaluation = evaluateBoard(stage, b);
    if (import.meta.env.DEV) console.log(`[eval] 面 ${stage.id}: ${(performance.now() - t0).toFixed(1)} ms`);
    showEvaluation(lastEvaluation);
    checkPassed(b, lastEvaluation);
  };

  function scheduleEvaluate(b: BoardState): void {
    if (b === evaluatedBoard || b === pendingBoard) return;
    pendingBoard = b;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const next = pendingBoard;
      pendingBoard = null;
      if (next) runEvaluation(next);
    });
  }

  // グラフの大きさが変わったら(開閉・回転)描き直す
  const graphObserver = new ResizeObserver(() => {
    if (lastEvaluation && graphSvg.clientWidth > 0) renderGraph(graphSvg, { stage, target: getTarget(stage), evaluation: lastEvaluation });
  });
  graphObserver.observe(graphSvg);

  // 盤面の描画。サイズが決まってから(DOM に載せてから)ビューポートを作る
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const draw = (b: BoardState): void => {
    renderBoard(svg, b, stage.markers, view);
    scheduleEvaluate(b);
  };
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
    sheet?.close();
    if (frame) cancelAnimationFrame(frame);
    graphObserver.disconnect();
    unsubscribe();
    interaction.destroy();
    tray?.destroy();
    viewport.destroy();
    screen.remove();
  };
};
