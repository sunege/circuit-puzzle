import { stageMarkers } from '../../stages/types';
import { createBoardTime } from './boardTime';
import { EMPTY_BOARD } from '../../board/model';
import { gateRingWarning } from '../../board/gates';
import type { BoardState, PartType } from '../../board/model';
import { buy, isCleared, sell } from '../../game/progress';
import { getStage } from '../../stages';
import type { Evaluation } from '../../stages/evaluate';
import { h } from '../dom';
import { boardBounds, contentBounds } from '../board/geometry';
import { createBoardInteraction } from '../board/interaction';
import { renderBoard } from '../board/render';
import { s } from '../board/svg';
import { createViewport } from '../board/viewport';
import { grantedMessage } from '../granted';
import { debutCardType } from '../partCards';
import { onWideChange } from '../layout';
import { createCostLine, showsCost } from '../costLine';
import { boardWarningText } from '../measure';
import { setMeasureHook } from '../devHooks';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { redoBoard, saveBoardNow, undoBoard, updateSave } from '../state';
import type { MountScreen } from '../state';
import { mountTray } from '../tray';
import { createBoardBanner } from './boardBanner';
import { currentDraft } from '../customDraftStore';
import { mountCustomMaker } from './customMaker';
import { createCoach } from './coachController';
import { createBoardSaver } from './boardSaver';
import { hintLessons } from './hintLessons';
import { attachHistoryButtons } from './playHistory';
import { openLabFiles } from './labFilesSheet';
import { createAmpSoundButtons, showsAmpSound } from './ampSoundButtons';
import { createLabHeadButtons } from './labHeadButtons';
import { createLabRefine } from './labRefine';
import { DEFAULT_LAB_VIEW } from '../labView';
import type { LabHeadButtons } from './labHeadButtons';
import { openLabSettings } from './labSettingsSheet';
import { openSourceSheet } from './sourceSheet';
import { createGhost } from './ghostController';
import { createGraphStatus } from './graphStatus';
import { createLogicPanel } from '../logicTable';
import { hintBody } from './hintSheet';
import { openPartCard } from './partCard';
import { createEvalScheduler } from './evalScheduler';
import { createLiveToggle } from './liveToggle';
import { createMeasureController } from './measureController';
import { attachBoardTools, createBoardToolButtons } from './playBoardTools';
import { announcePlayback } from './playbackHint';
import { attachPlayKeys, SHORTCUTS, shortcutHelpBody } from './playKeys';
import { createClearHandler } from './playPass';
import { createAnswerFlow } from './answerSheet';
import { createPlayHeader } from './playHeader';
import { createCalcMemory, openCalc } from './calcSheet';
import { createLabScope } from './labScope';
import { createLabSweep } from './labSweep';
import { createZoomToggle } from './zoomToggle';

const TOAST_MS = 3000;
const ZOOM_STEP = 1.25; // ＋ / − ボタン 1 回の拡大率

export const mountPlay: MountScreen = (root, store) => {
  const play = store.getState().play;
  if (!play) return () => {};
  const stage = getStage(play.stageId);

  const { header, undo, redo, clear, hintButton, settingsButton, filesButton, answerButton, measureCount, calcButton, coins } = createPlayHeader(stage, store);

  // 目標文は常に出す(2 行まで。タップで全文をシートに)
  const goal = h('p', { class: 'goal', role: 'button', tabindex: '0', 'aria-label': `目標: ${stage.goal}(タップで全文)` }, stage.goal);
  const svg = s('svg', { class: 'board-svg', role: 'img', 'aria-label': '回路の盤面' });
  const fit = h('button', { class: 'btn board-fit', type: 'button', 'aria-label': '回路が収まる表示に合わせる', title: `回路に合わせる (${SHORTCUTS.fit})` }, '全体');
  const zoomOut = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '縮小', title: `縮小 (${SHORTCUTS.zoomOut})` }, '−');
  const zoomIn = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '拡大', title: `拡大 (${SHORTCUTS.zoomIn})` }, '＋');
  const toolButtons = createBoardToolButtons(stage.lab === true, stage.fault !== undefined); // 故障の面は「範囲」「消す」なし(T104)
  // 広い画面だけに出す操作の一覧(T34)
  const helpButton = h('button', { class: 'btn board-help wide-only', type: 'button', 'aria-label': '操作の一覧' }, '? 操作');
  const tools = h('div', { class: stage.lab ? 'board-tools lab-tools' : 'board-tools' }, ...(toolButtons.probe ? [toolButtons.probe, h('span', { class: 'board-tools-break' })] : []), helpButton, zoomOut, zoomIn, fit, toolButtons.testerGroup, toolButtons.select, toolButtons.erase);
  const shortWarning = h('div', { class: 'short-warning', role: 'alert', hidden: '' }, 'ショートしています');
  // 盤の上に重ねるのは右下の隅の警告とボタン・上端のバナー・選んだ部品のツールバー
  const corner = h('div', { class: 'board-corner' }, shortWarning, tools);
  // 知らせと案内は目標文を置き換えず、盤の上端中央に重ねる
  const banner = createBoardBanner();
  const ghost = createGhost(stage, svg); // 置き場所のヒント(T64)
  const board = h('div', { class: 'board-area' }, svg, banner.el, ghost.el, corner);

  // グラフ(折りたたみ可)。見出し行に「出力」ボタン(左)・測定の結果・開閉ボタン(右端)、その下にグラフ本体の svg
  const errorEl = h('span', { class: 'graph-error' });
  const graphSvg = s('svg', { class: 'graph-svg', role: 'img', 'aria-label': '目標と出力の波形' });
  const toggle = h('button', { class: 'graph-toggle', type: 'button', 'aria-expanded': 'true', 'aria-label': 'グラフを隠す' }, '▾');
  const runButton = h('button', { class: 'btn btn-primary graph-run', type: 'button', disabled: '', title: `出力 (${SHORTCUTS.run})` });
  const graphBody = h('div', { class: 'graph-body' }, graphSvg);
  const labScope = stage.lab ? createLabScope(() => (measure.refresh(), csv?.syncView()), stage.durationS) : undefined; // 実験室のグラフの表示の状態(T125・T126)
  const viewScope = labScope ?? (stage.lesson ? createLabScope(() => measure.refresh(), stage.durationS) : undefined); // 単元の面の凡例の出し隠し。盤を開いている間だけ(T177)
  const labRefine = stage.lab
    ? createLabRefine({
        stage, getMeasurement: () => measure.last(), getPresent: () => presentBoard(), getView: labScope?.get ?? (() => DEFAULT_LAB_VIEW),
        plotWidth: () => { const b = measure.geometry()?.box; return b ? b.x1 - b.x0 : 0; },
        onChange: () => (measure.refresh(), csv?.syncView()),
      })
    : undefined; // 拡大した区間の細かい計算(T129)
  const labSweep = stage.lab && labScope ? createLabSweep({ stage, getPresent: () => presentBoard(), getView: labScope.get, onChange: () => (measure.refresh(), csv?.syncView()) }) : undefined; // 周波数特性(T131)
  const csv: LabHeadButtons | null = labScope ? createLabHeadButtons(() => measure.last(), () => store.getState().save.lab?.currentName ?? '名前なし', (t) => banner.toast(t, 8000), {
    scope: labScope, durationS: stage.durationS, host: () => screen, anchor: () => graph, keepOpen: (t) => graph.contains(t) || corner.contains(t),
    graphBody, graphSvg, mode: () => csv?.mode.get() ?? 'wave', playTime: () => measure.playback()?.t ?? null, geometry: () => measure.geometry(), refine: labRefine, sweep: labSweep,
  }) : null; // T95・T99・T126
  // 実験室は見出し行に測定の結果を出さない(値はカーソルやテスターで読む。結果の文字でボタンの段がずれないように)
  const graphInfo = stage.lab ? null : h('div', { class: 'graph-info' }, errorEl);
  const ampSound = showsAmpSound(stage) ? createAmpSoundButtons(stage, () => measure.last(), (t) => banner.toast(t, 8000)) : null; // 音の面の「🔊 目標」「🔊 出力」(T196)
  const graphHead: HTMLElement = h('div', { class: 'graph-head' }, runButton, graphInfo, csv?.el, ampSound?.el, toggle);
  // 状態の行: 外れたときの手がかり > テスターの「2 点の差」・案内 > 空。中身がなくても 1 行ぶんの高さを取る
  const statusEl = h('div', { class: 'graph-status', 'aria-live': 'polite' });
  const logic = createLogicPanel(stage); // 論理の面の真理値表(T113)
  const graph: HTMLElement = h('section', { class: 'graph-area' }, graphHead, statusEl, ...(logic ? [logic.el] : []), graphBody);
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
  const cost = showsCost(stage) ? createCostLine(stage) : null; // 実験室・ブラックボックス・単元の面にコストの目安はない(T72・T106・T179)
  cost?.update(play.history.present);
  trayEl.append(...(cost ? [cost.el] : []), trayBody);

  // 狭い画面では main・side は display: contents で 1 列に並ぶ。広い画面では左に盤、右の列にグラフとトレイ(T34)
  const main = h('div', { class: 'play-main' }, goal, board);
  const side = h('div', { class: 'play-side sheet-dock' }, graph, trayEl);
  const screen = h('div', { class: stage.lesson ? 'screen play lesson' : 'screen play' }, header, main, side);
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
  let hintsShown = 1; // 何段目まで開いたか(T36)。面を出たら戻る
  const showGhost = (): void => (sheet?.close(), ghost.show());
  const hints = (): Node[] => [
    hintBody(stage.hints, hintsShown, (n) => (hintsShown = n), stage.fault ? undefined : showGhost), // 故障の面は置き場所がない(T104)
    hintLessons(store, stage.id, () => saveBoardNow(store, stage.id, presentBoard())), // 単元へ(T145)
  ].filter((n): n is HTMLElement => n !== null);
  hintButton.addEventListener('click', () => openInfo('ヒント', hints(), 'hints'));
  settingsButton?.addEventListener('click', () => openOverlay(() => openLabSettings(screen, store))); // T92
  filesButton?.addEventListener('click', () => openOverlay(() => openLabFiles(screen, store))); // T94
  const calcMemory = createCalcMemory(); // 電卓のタブと入力は画面を離れるまで覚える(T187)
  calcButton?.addEventListener('click', () => openOverlay(() => openCalc(screen, calcMemory)));
  const clears = createClearHandler({ store, stage, screen, openOverlay });
  const answer = stage.blackBox && answerButton && measureCount
    ? createAnswerFlow({ box: stage.blackBox, screen, answerButton, countEl: measureCount, openOverlay, onCorrect: (a) => clears.answered(presentBoard(), a) })
    : null; // ブラックボックスの面の「答える」(T106)
  /** 部品カード(初登場の面・トレイの「? 説明」・固定部品のタップ。T62)。 */
  const openCard = (type: PartType): void => openOverlay(() => openPartCard(screen, type));
  helpButton.addEventListener('click', () => openInfo('操作', shortcutHelpBody(), 'help'));
  // 広い画面ではグラフを畳まない(開閉ボタンは CSS で隠す)
  const stopWide = onWideChange((wide) => {
    if (wide && !open) toggle.click();
  });

  // 再計算: 盤面が変わるたびに評価し直す(検証エラー・ショートの警告・試しの線のため)。連続操作中は 1 フレーム 1 回にまとめる(evalScheduler)。
  // 出力の線とクリアは「出力」で測定したときだけ(measureController)
  // スイッチ記号と LED の光の時刻(T71・T83)。ふだんは 0、再生中は再生の時刻、測定した盤面のままなら観測時間の最後
  let drawnBoard: BoardState | null = null; // 今 svg に描いてある盤面(LED の光を重ねる先)
  const boardTime = createBoardTime(stage, svg, () => drawnBoard);
  const presentBoard = (): BoardState => store.getState().play?.history.present ?? EMPTY_BOARD;
  const evals = createEvalScheduler({
    stage,
    isPreview: (b) => b !== presentBoard(),
    onEvaluated: (ev, b) => {
      showEvaluation(ev);
      banner.setAlert(gateRingWarning(b, ev.sim)); // ゲートの輪(T116)
      boardTime.glow(ev); // LED の光(T46)
    },
  });

  // 測定: 結果の通りに合格したら、クリアの記録と結果シートを出す
  const zoom = createZoomToggle(stage, () => measure.refresh()); // ripple の面だけ「判定区間を拡大」(T35)
  if (zoom.el) graphBody.append(zoom.el);
  const live = createLiveToggle(() => measure.refresh()); // 試し(いまの回路の点線)のオン・オフ(T67)
  graphBody.append(live.el);
  const measure = createMeasureController({
    stage,
    labView: viewScope?.get,
    labRefine,
    labSweep,
    onToggleProbe: viewScope?.toggle,
    onMoveCursor: labScope?.moveCursor,
    runButton,
    infoEl: errorEl,
    onHints: (hints, m, st) => (status.setHints(hints), logic?.update(m ?? null, st ?? 'none')),
    graphSvg,
    graphBody,
    boardSvg: svg,
    lockEls: [header, board, trayEl],
    getZoom: zoom.get,
    zoomButton: zoom.el,
    liveButton: live.el,
    mode: csv?.mode, // 実験室のグラフの種類(T98・T130)
    getLive: live.get,
    getLiveInset: live.legendInset,
    getShown: () => drawnBoard ?? presentBoard(),
    onSwitchTime: (t) => boardTime.setSwitchTime(t),
    onPlayback: (v) => (boardTime.setPlayback(v), announcePlayback(v, banner), interaction.setPlayback(v), v && v.phase !== 'first' && v.phase !== 'ended' && labScope?.follow(v.t)), // 拡大の窓のページ送り(T126)
    corner,
    tools,
    tester: toolButtons.testerGroup,
    getPresent: presentBoard,
    onChange: () => (coach.update(), csv?.sync(), ampSound?.sync(), answer?.measured()),
    evaluate: (b) => evals.peek(b),
    ensureGraphOpen: () => {
      if (!open) toggle.click();
    },
    onPass: clears.pass,
  });
  // はじめの案内(面 1 でまだクリアしていないときだけ。T63)
  const coach = createCoach(
    { stage, svg, banner, runButton, getBoard: presentBoard, hasRun: () => measure.hasRun(), isBusy: () => measure.busy() },
    !isCleared(store.getState().save, stage.id),
  );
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

  // グラフの大きさが変わったら(開閉・回転)描き直す
  const graphObserver = new ResizeObserver(() => {
    if (graphSvg.clientWidth > 0) measure.refresh();
  });
  graphObserver.observe(graphSvg);

  // 盤面の描画。サイズが決まってから(DOM に載せてから)ビューポートを作る
  const view = { cols: stage.board.cols, rows: stage.board.rows };
  const draw = (b: BoardState, movingIds?: ReadonlySet<string>): void => {
    if (!measure.busy()) boardTime.reset(measure.boardTime(b));
    renderBoard(svg, b, stageMarkers(stage, b), view, movingIds, boardTime.at, stage);
    measure.reattach(); // 電流の流れの層は描き直すと外れる
    drawnBoard = b;
    ghost.redraw();
    boardTime.glow(evals.last()); // 位置は今の盤、明るさは直前の評価(次の評価で合う)
    evals.schedule(b);
  };
  draw(store.getState().play?.history.present ?? EMPTY_BOARD);
  // 表示は盤全体ではなく回路の範囲に合わせる(動かせる範囲は盤全体)。右下のボタン群(.board-corner)の帯は使わない
  const viewport = createViewport(
    svg,
    boardBounds(view.cols, view.rows),
    () => contentBounds(store.getState().play?.history.present ?? EMPTY_BOARD, stageMarkers(stage, store.getState().play?.history.present), view.cols, view.rows),
    { fitInsets: () => ({ bottom: Math.max(0, board.getBoundingClientRect().bottom - corner.getBoundingClientRect().top) }) },
  );
  fit.addEventListener('click', () => viewport.fit());
  zoomIn.addEventListener('click', () => viewport.zoomBy(ZOOM_STEP));
  zoomOut.addEventListener('click', () => viewport.zoomBy(1 / ZOOM_STEP));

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
    evaluate: (b) => evals.evaluateNow(b),
    onToolChange: () => boardTools.sync(),
    onTesterDiff: (text) => boardTools.setTesterDiff(text),
    onFixedPartTap: openCard,
    onPartCard: openCard, // 動かせる固定部品の「? 説明」(T88)
    onSourceSettings: (id) => { sheet?.close(); sheet = openSourceSheet(screen, store, id); }, // 実験室の信号源の「設定」(T89)
    onRendered: (state) => coach.update(state),
  });
  coach.update();
  // テスターの「2 点の差」と案内は状態の行に出す
  const boardTools = attachBoardTools(toolButtons, interaction, status.setTester, () => { if (!measure.playback()) measure.stopFlow(); }); // 再生の行のテスターは流れを止めない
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
    openCard,
  });

  // 問題を作る状態(T109): 実験室で「📝 問題にする」を押したあと
  const draft = stage.lab ? currentDraft() : null;
  const stopMaker = draft ? mountCustomMaker({ store, draft, screen, boardArea: board, svg, banner }) : null;

  // 初登場の素子をもらった面では、その部品のカードを 1 枚開く(T62)
  const debutType = debutCardType(play.granted, stage.id);
  if (debutType) openCard(debutType);

  // 盤面の保存(500 ms まとめて書く。離れるとき・ページを閉じるときは即座に)
  const saver = createBoardSaver(store, stage.id);

  // 元に戻す・やり直す・全消去
  const history = attachHistoryButtons(screen, store, { undo, redo, clear });

  // キー操作: 元に戻す・やり直す・テスター・拡大縮小・回路に合わせる・出力(シートやダイアログが開いている間は効かない)
  const detachKeys = attachPlayKeys({
    // たたんだ結果シート(.peek)は盤とグラフをふさがないので、キーも通す
    isBlocked: () => history.confirming() || measure.busy() || screen.querySelector('.sheet-overlay:not(.peek), .dialog-overlay') !== null,
    playbackActive: () => measure.playback() !== null,
    playback: (k) => measure.playbackKey(k),
    hasSelection: interaction.hasSelection,
    undo: () => undoBoard(store),
    redo: () => redoBoard(store),
    toggleTester: () => toolButtons.tester.click(),
    zoomIn: () => viewport.zoomBy(ZOOM_STEP),
    zoomOut: () => viewport.zoomBy(1 / ZOOM_STEP),
    fit: () => viewport.fit(),
    run: () => {
      if (!runButton.disabled) runButton.click();
    },
  });

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save !== prev.save) {
      coins?.set(state.save.coins);
      tray?.update();
    }
    if (state.play?.history === prev.play?.history) return;
    history.sync();
    const present = state.play?.history.present;
    if (!present || present === prev.play?.history.present) return;
    interaction.render();
    tray?.update();
    cost?.update(present);
    measure.refresh();
    saver.schedule(present);
  });

  return () => {
    stopMaker?.();
    detachKeys();
    stopWide();
    banner.destroy(), csv?.destroy(), ampSound?.stop(), labSweep?.destroy(), answer?.destroy();
    status.destroy();
    unsubscribe();
    saver.destroy();
    sheet?.close();
    evals.destroy();
    setMeasureHook(null);
    measure.destroy();
    graphObserver.disconnect();
    interaction.destroy();
    tray?.destroy();
    viewport.destroy();
    screen.remove();
  };
};
