import { canRedo, canUndo } from '../../board/history';
import { stageMarkers } from '../../stages/types';
import { EMPTY_BOARD } from '../../board/model';
import type { BoardState } from '../../board/model';
import { applyClear, buy, isCleared, sell } from '../../game/progress';
import { allStages, getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import type { Evaluation } from '../../stages/evaluate';
import { h } from '../dom';
import { boardBounds, contentBounds } from '../board/geometry';
import { createBoardInteraction } from '../board/interaction';
import { ledGlows, renderLedGlows } from '../board/ledGlow';
import { renderBoard } from '../board/render';
import { s } from '../board/svg';
import { createViewport } from '../board/viewport';
import { grantedMessage } from '../granted';
import { onWideChange } from '../layout';
import { createCoinChip } from '../coins';
import { createCostLine } from '../costLine';
import { confirmDialog } from '../dialog';
import { boardWarningText } from '../measure';
import { setMeasureHook } from '../devHooks';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { clearAll, gotoShop, gotoStage, gotoStageSelect, redoBoard, undoBoard, updateSave } from '../state';
import type { MountScreen } from '../state';
import { mountTray } from '../tray';
import { createBoardBanner } from './boardBanner';
import { createBoardSaver } from './boardSaver';
import { createGraphStatus } from './graphStatus';
import { hintBody } from './hintSheet';
import { createMeasureController } from './measureController';
import { attachPlayKeys, SHORTCUTS, shortcutHelpBody } from './playKeys';
import { showReference } from './reference';
import { finaleText, showResult } from './result';
import { createZoomToggle } from './zoomToggle';

const TOAST_MS = 3000;
/** ＋ / − ボタン 1 回の拡大率。 */
const ZOOM_STEP = 1.25;

export const mountPlay: MountScreen = (root, store) => {
  const play = store.getState().play;
  if (!play) return () => {};
  const stage = getStage(play.stageId);

  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '一覧へ戻る' }, '←');
  back.addEventListener('click', () => gotoStageSelect(store));

  const undo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '元に戻す', title: `元に戻す (${SHORTCUTS.undo})` }, '↶');
  const redo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'やり直す', title: `やり直す (${SHORTCUTS.redo})` }, '↷');
  const clear = h('button', { class: 'btn', type: 'button' }, '全消去');
  const hintButton = h('button', { class: 'btn', type: 'button' }, 'ヒント');

  const coins = createCoinChip(store.getState().save.coins);
  const header = h(
    'header',
    { class: 'header' },
    back,
    h('h1', { class: 'header-title' }, `面 ${stage.id} ${stage.title}`),
    coins.el,
    undo,
    redo,
    clear,
    hintButton,
  );

  // 目標文は常に出す(2 行まで。タップで全文をシートに)
  const goal = h('p', { class: 'goal', role: 'button', tabindex: '0', 'aria-label': `目標: ${stage.goal}(タップで全文)` }, stage.goal);
  const svg = s('svg', { class: 'board-svg', role: 'img', 'aria-label': '回路の盤面' });
  const fit = h('button', { class: 'btn board-fit', type: 'button', 'aria-label': '回路が収まる表示に合わせる', title: `回路に合わせる (${SHORTCUTS.fit})` }, '全体');
  const zoomOut = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '縮小', title: `縮小 (${SHORTCUTS.zoomOut})` }, '−');
  const zoomIn = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '拡大', title: `拡大 (${SHORTCUTS.zoomIn})` }, '＋');
  const testerButton = h(
    'button',
    { class: 'btn board-tester', type: 'button', 'aria-pressed': 'false', 'aria-label': 'テスター(点の電圧を測る)', title: `テスター (${SHORTCUTS.tester})` },
    'テスター',
  );
  const selectButton = h(
    'button',
    { class: 'btn board-select', type: 'button', 'aria-pressed': 'false', 'aria-label': '範囲選択(囲んだ部品と配線をまとめて選ぶ)', title: '範囲選択 (Shift+ドラッグ)' },
    '範囲',
  );
  const eraseButton = h(
    'button',
    { class: 'btn board-erase', type: 'button', 'aria-pressed': 'false', 'aria-label': '消しゴム(なぞった配線を消す)', title: '消しゴム (なぞった配線を消す)' },
    '消す',
  );
  // 広い画面だけに出す操作の一覧(T34)
  const helpButton = h('button', { class: 'btn board-help wide-only', type: 'button', 'aria-label': '操作の一覧' }, '? 操作');
  const tools = h('div', { class: 'board-tools' }, helpButton, zoomOut, zoomIn, fit, testerButton, selectButton, eraseButton);
  const shortWarning = h('div', { class: 'short-warning', role: 'alert', hidden: '' }, 'ショートしています');
  // 盤の上に重ねるのは右下の隅の警告とボタン・上端のバナー・選んだ部品のツールバー
  const corner = h('div', { class: 'board-corner' }, shortWarning, tools);
  // 知らせと案内は目標文を置き換えず、盤の上端中央に重ねる
  const banner = createBoardBanner();
  const board = h('div', { class: 'board-area' }, svg, banner.el, corner);

  // グラフ(折りたたみ可)。見出し行に「出力」ボタン(左)・測定の結果・開閉ボタン(右端)、その下にグラフ本体の svg
  const errorEl = h('span', { class: 'graph-error' });
  const graphSvg = s('svg', { class: 'graph-svg', role: 'img', 'aria-label': '目標と出力の波形' });
  const toggle = h('button', { class: 'graph-toggle', type: 'button', 'aria-expanded': 'true', 'aria-label': 'グラフを隠す' }, '▾');
  const runButton = h('button', { class: 'btn btn-primary graph-run', type: 'button', disabled: '', title: `出力 (${SHORTCUTS.run})` });
  const graphHead = h('div', { class: 'graph-head' }, runButton, h('div', { class: 'graph-info' }, errorEl), toggle);
  // 状態の行: 外れたときの手がかり > テスターの「2 点の差」・案内 > 空。中身がなくても 1 行ぶんの高さを取る
  const statusEl = h('div', { class: 'graph-status', 'aria-live': 'polite' });
  const graphBody = h('div', { class: 'graph-body' }, graphSvg);
  const graph = h('section', { class: 'graph-area' }, graphHead, statusEl, graphBody);
  const status = createGraphStatus({ row: statusEl, overlayHost: graphBody, area: graph });
  let open = true;
  toggle.addEventListener('click', () => {
    open = !open;
    graph.classList.toggle('collapsed', !open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'グラフを隠す' : 'グラフを見る');
    toggle.textContent = open ? '▾' : '▸';
  });

  // トレイの場所: 上の端にコストの目安。その下に部品トレイ(部品を選んでいる間も出したまま。操作は盤の上のツールバー)
  const trayEl = h('footer', { class: 'tray' });
  const trayBody = h('div', { class: 'tray-body' });
  const cost = createCostLine(stage);
  cost.update(play.history.present);
  trayEl.append(cost.el, trayBody);

  // 狭い画面では main・side は display: contents で 1 列に並ぶ。広い画面では左に盤、右の列にグラフとトレイ(T34)
  const main = h('div', { class: 'play-main' }, goal, board);
  const side = h('div', { class: 'play-side sheet-dock' }, graph, trayEl);
  const screen = h('div', { class: 'screen play' }, header, main, side);
  root.append(screen);

  // 初登場の素子をもらったときの知らせ(3 秒で消える)
  const grantedText = grantedMessage(play.granted);
  if (grantedText) banner.toast(grantedText, TOAST_MS);

  // 重ねて出しているシート(ヒント・結果)。画面を離れるときに閉じる
  let sheet: Sheet | null = null;
  const openOverlay = (make: () => Sheet): void => {
    sheet?.close();
    const made = make();
    sheet = made;
  };
  /** 閉じるだけのシート(目標の全文・ヒント・操作の一覧)。 */
  const openInfo = (title: string, body: Node[], className?: string): void =>
    openOverlay(() => openSheet(screen, { title, className, body, actions: [{ label: '閉じる', primary: true, onClick: () => {} }] }));
  const openGoal = (): void => openInfo('目標', [h('p', { class: 'sheet-text' }, stage.goal)]);
  goal.addEventListener('click', openGoal);
  goal.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    openGoal();
  });
  // 何段目まで開いたか(T36)。面を出たら戻る。セーブには入れない
  let hintsShown = 1;
  hintButton.addEventListener('click', () =>
    openInfo('ヒント', [hintBody(stage.hints, hintsShown, (n) => (hintsShown = n))], 'hints'),
  );
  helpButton.addEventListener('click', () => openInfo('操作', shortcutHelpBody(), 'help'));
  // 広い画面ではグラフを畳まない(開閉ボタンは CSS で隠す)
  const stopWide = onWideChange((wide) => {
    if (wide && !open) toggle.click();
  });

  // 再計算: 盤面が変わるたびに評価し直す(検証エラーとショートの警告のため)。連続操作中は 1 フレーム 1 回にまとめる。
  // 出力の線とクリアは「出力」で測定したときだけ(measureController)
  let lastEvaluation: Evaluation | null = null;
  let evaluatedBoard: BoardState | null = null;
  let drawnBoard: BoardState | null = null; // 今 svg に描いてある盤面(LED の光を重ねる先)
  let pendingBoard: BoardState | null = null;
  let frame = 0;
  const presentBoard = (): BoardState => store.getState().play?.history.present ?? EMPTY_BOARD;

  // 測定: 結果の通りに合格したら、クリアの記録と結果シートを出す
  const isLast = stage.id === Math.max(...allStages().map((x) => x.id));
  // ripple の面だけ、グラフ本体の右上に「判定区間を拡大」(状態はこの画面の中だけ)
  const zoom = createZoomToggle(stage, () => measure.refresh());
  if (zoom.el) graphBody.append(zoom.el);
  const measure = createMeasureController({
    stage,
    runButton,
    infoEl: errorEl,
    onHints: (hints) => status.setHints(hints),
    graphSvg,
    graphBody,
    boardSvg: svg,
    lockEls: [header, board, trayEl],
    getZoom: zoom.get,
    zoomButton: zoom.el,
    getPresent: presentBoard,
    evaluate: (b) => (b === evaluatedBoard && lastEvaluation ? lastEvaluation : evaluateBoard(stage, b)),
    ensureGraphOpen: () => {
      if (!open) toggle.click();
    },
    onPass: ({ board: measured, evaluation }) => {
      const result = evaluation.judge;
      if (!result) return;
      let coinsEarned = 0;
      updateSave(store, (save) => {
        const applied = applyClear(save, stage.id, result.stars, measured);
        coinsEarned = applied.coinsEarned;
        return applied.save;
      });
      const cleared = allStages().filter((x) => isCleared(store.getState().save, x.id)).length;
      const finale = finaleText(isLast, cleared, allStages().length);
      const openResult = (): void =>
        openOverlay(() =>
          showResult(screen, {
            stage,
            result,
            isLast,
            finale,
            coinsEarned,
            onNext: () => (isLast ? gotoStageSelect(store) : gotoStage(store, stage.id + 1)),
            onShop: () => gotoShop(store, stage.id),
            onReference: () =>
              openOverlay(() => showReference(screen, { stage, board: measured, onBack: openResult })),
          }),
        );
      openResult();
    },
  });
  setMeasureHook(() => measure.start(false));
  measure.refresh();

  const showEvaluation = (ev: Evaluation): void => {
    measure.refresh(ev);
    const warning = boardWarningText(ev); // ショートか火花(T44)
    if (warning === null) shortWarning.hidden = true;
    else if (shortWarning.hidden || shortWarning.textContent !== warning) {
      shortWarning.textContent = warning;
      shortWarning.hidden = false; // 表示し直すたびに揺れが最初から始まる
    }
  };

  const runEvaluation = (b: BoardState): void => {
    evaluatedBoard = b;
    const t0 = performance.now();
    lastEvaluation = evaluateBoard(stage, b);
    if (import.meta.env.DEV) console.log(`[eval] 面 ${stage.id}: ${(performance.now() - t0).toFixed(1)} ms`);
    showEvaluation(lastEvaluation);
    if (drawnBoard) renderLedGlows(svg, ledGlows(drawnBoard, lastEvaluation)); // LED の光(T46)
  };

  function scheduleEvaluate(b: BoardState): void {
    if (b === evaluatedBoard || b === pendingBoard) return;
    pendingBoard = b;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const next = pendingBoard;
      pendingBoard = null;
      if (next && next !== evaluatedBoard) runEvaluation(next);
    });
  }

  // グラフの大きさが変わったら(開閉・回転)描き直す
  const graphObserver = new ResizeObserver(() => {
    if (graphSvg.clientWidth > 0) measure.refresh();
  });
  graphObserver.observe(graphSvg);

  // 盤面の描画。サイズが決まってから(DOM に載せてから)ビューポートを作る
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const draw = (b: BoardState): void => {
    renderBoard(svg, b, stageMarkers(stage), view);
    drawnBoard = b;
    renderLedGlows(svg, ledGlows(b, lastEvaluation)); // 位置は今の盤、明るさは直前の評価(次の評価で合う)
    scheduleEvaluate(b);
  };
  draw(store.getState().play?.history.present ?? EMPTY_BOARD);
  // 表示は盤全体ではなく回路の範囲に合わせる(動かせる範囲は盤全体)
  // 右下のボタン群(.board-corner)の帯は使わずに回路を収める
  const viewport = createViewport(
    svg,
    boardBounds(view.cols, view.rows),
    () => contentBounds(store.getState().play?.history.present ?? EMPTY_BOARD, stageMarkers(stage), view.cols, view.rows),
    { fitInsets: () => ({ bottom: Math.max(0, board.getBoundingClientRect().bottom - corner.getBoundingClientRect().top) }) },
  );
  fit.addEventListener('click', () => viewport.fit());
  zoomIn.addEventListener('click', () => viewport.zoomBy(ZOOM_STEP));
  zoomOut.addEventListener('click', () => viewport.zoomBy(1 / ZOOM_STEP));

  // テスターの「2 点の差」と案内は状態の行に出す
  let testerOn = false;
  let testerDiff: string | null = null;
  const syncTesterRow = (): void => status.setTester(testerOn, testerDiff);

  // 編集用のハンドラは viewport より後に登録する(2 本指の操作を先に viewport が受けるため)
  let tray: ReturnType<typeof mountTray> | null = null;
  const interaction = createBoardInteraction({
    svg,
    host: board,
    toolbarAvoid: () => [banner.el, corner],
    store,
    stage,
    viewport,
    draw,
    onArmedChange: () => tray?.update(),
    onHint: (message, warn) => banner.setHint(message, warn),
    isLocked: measure.busy,
    // テスターの読み取りは、盤面が変わった直後でも合うように、まだ評価していなければその場で評価する
    evaluate: (b) => {
      if (b !== evaluatedBoard || !lastEvaluation) runEvaluation(b);
      return lastEvaluation ?? evaluateBoard(stage, b);
    },
    onToolChange: () => syncToolButtons(),
    onTesterDiff: (text) => {
      testerDiff = text;
      syncTesterRow();
    },
  });
  // テスター・範囲・消すは同時にオンにならない(1 つをオンにすると他はオフ)
  const syncToolButtons = (): void => {
    const tool = interaction.getTool();
    for (const [button, on] of [
      [testerButton, interaction.isTester()],
      [selectButton, tool === 'select'],
      [eraseButton, tool === 'erase'],
    ] as const) {
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
  };
  const setTester = (on: boolean): void => {
    if (on) interaction.setTool(null);
    testerOn = on;
    interaction.setTester(on);
    syncTesterRow();
    syncToolButtons();
  };
  const toggleTool = (tool: 'select' | 'erase'): void => {
    const on = interaction.getTool() !== tool;
    if (on && interaction.isTester()) setTester(false);
    interaction.setTool(on ? tool : null);
    syncToolButtons();
  };
  testerButton.addEventListener('click', () => setTester(!interaction.isTester()));
  selectButton.addEventListener('click', () => toggleTool('select'));
  eraseButton.addEventListener('click', () => toggleTool('erase'));
  tray = mountTray(trayBody, stage, () => store.getState().play?.history.present ?? EMPTY_BOARD, interaction, {
    getSave: () => store.getState().save,
    // トレイの「＋ 買う」(T40)。ショップと同じく押すたびにすぐ売り買いする
    trade: (key, n) =>
      updateSave(store, (save) => {
        let next = save;
        for (let i = 0; i < Math.abs(n); i++) next = n > 0 ? buy(next, key) : sell(next, key);
        return next;
      }),
    popoverHost: screen,
  });

  // 盤面の保存(500 ms まとめて書く。離れるとき・ページを閉じるときは即座に)
  const saver = createBoardSaver(store, stage.id);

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

  // キー操作: 元に戻す・やり直す・テスター・拡大縮小・回路に合わせる・出力(シートやダイアログが開いている間は効かない)
  const detachKeys = attachPlayKeys({
    isBlocked: () => confirming || measure.busy() || screen.querySelector('.sheet-overlay, .dialog-overlay') !== null,
    undo: () => undoBoard(store),
    redo: () => redoBoard(store),
    toggleTester: () => testerButton.click(),
    zoomIn: () => viewport.zoomBy(ZOOM_STEP),
    zoomOut: () => viewport.zoomBy(1 / ZOOM_STEP),
    fit: () => viewport.fit(),
    run: () => {
      if (!runButton.disabled) runButton.click();
    },
  });

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save !== prev.save) {
      coins.set(state.save.coins);
      tray?.update();
    }
    if (state.play?.history === prev.play?.history) return;
    syncHistoryButtons();
    const present = state.play?.history.present;
    if (!present || present === prev.play?.history.present) return;
    interaction.render();
    tray?.update();
    cost.update(present);
    measure.refresh();
    saver.schedule(present);
  });

  return () => {
    detachKeys();
    stopWide();
    banner.destroy();
    status.destroy();
    unsubscribe();
    saver.destroy();
    sheet?.close();
    if (frame) cancelAnimationFrame(frame);
    setMeasureHook(null);
    measure.destroy();
    graphObserver.disconnect();
    interaction.destroy();
    tray?.destroy();
    viewport.destroy();
    screen.remove();
  };
};
