import { stageMarkers } from '../../stages/types';
import { kitLines } from '../../stages/kit';
import { createBoardTime } from './boardTime';
import { EMPTY_BOARD } from '../../board/model';
import { gateRingWarning } from '../../board/gates';
import type { BoardState, PartType } from '../../board/model';
import { isCleared } from '../../game/progress';
import { getStage } from '../../stages';
import type { Evaluation } from '../../stages/evaluate';
import { h } from '../dom';
import { boardBounds, contentBounds } from '../board/geometry';
import { createBoardInteraction } from '../board/interaction';
import { renderBoard } from '../board/render';
import { createViewport } from '../board/viewport';
import { grantedMessage } from '../granted';
import { debutCardType } from '../partCards';
import { onWideChange } from '../layout';
import { createCostLine, showsCost } from '../costLine';
import { boardWarningText } from '../measure';
import { setMeasureHook } from '../devHooks';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { gotoLabExamples, redoBoard, saveBoardNow, undoBoard, updateSave } from '../state';
import type { MountScreen } from '../state';
import { mountTray } from '../tray';
import { s } from '../board/svg';
import { createGraphToggle } from './graphToggle';
import { createBoardTop } from './playBoardTop';
import { currentDraft } from '../customDraftStore';
import { mountCustomMaker } from './customMaker';
import { createCoach } from './coachController';
import { createBoardSaver } from './boardSaver';
import { hintLessons } from './hintLessons';
import { attachHistoryButtons } from './playHistory';
import { openLabFiles } from './labFilesSheet';
import { labExampleGraphMode, labExampleIsSound, labExampleXySquare } from '../../game/labExamples';
import { createLabExampleBar } from './labExampleBar';
import type { LabExampleBar } from './labExampleBar';
import { createLabVoice } from './labVoice';
import { createAmpSoundButtons, showsAmpSound } from './ampSoundButtons';
import { createLabGraphTools } from './labGraphTools';
import { createLabGraphFrame } from './labGraphFrame';
import { createLivePanel } from './livePanel';
import type { LabHeadButtons } from './labHeadButtons';
import { openLabSettings } from './labSettingsSheet';
import { takeLabSettingsReopen } from './labSettingsReopen';
import { openSourceSheet } from './sourceSheet';
import { createGraphStatus } from './graphStatus';
import { createLogicPanel } from '../logicTable';
import { hintBody } from './hintSheet';
import { explainOf } from '../../learn/explain';
import { showExplain } from './explainSheet';
import { openPartCard } from './partCard';
import { createEvalScheduler } from './evalScheduler';
import { createMeasureController } from './measureController';
import { attachBoardTools } from './playBoardTools';
import { announcePlayback } from './playbackHint';
import { attachPlayKeys, SHORTCUTS, shortcutHelpBody } from './playKeys';
import { createGoalBar } from './goalBar';
import { createClearHandler } from './playPass';
import { createAnswerFlow } from './answerSheet';
import { createPlayHeader } from './playHeader';
import { createCalcMemory, openCalc } from './calcSheet';
import { createLabScope } from './labScope';
import { createZoomToggle } from './zoomToggle';
import { createPuzzleHeadButtons } from './puzzleHeadButtons';
import { canScope, canViewPuzzle } from '../puzzleView';
import { createScopeTool } from './scopeTool';
import { createTargetToggle } from './targetToggle';
import { resetVolt } from '../labView';

const TOAST_MS = 3000;
const ZOOM_STEP = 1.25; // ＋ / − ボタン 1 回の拡大率

export const mountPlay: MountScreen = (root, store) => {
  const play = store.getState().play;
  if (!play) return () => {};
  const stage = getStage(play.stageId);

  const { header, hintButton, explainButton, settingsButton, filesButton, examplesButton, answerButton, measureCount, calcButton, coins } = createPlayHeader(stage, store);

  // 目標の帯: 短い目標を常に出し、「詳細」で全文をシートに(openGoal は下で決める)
  const goalBar = createGoalBar(stage, () => openGoal());
  const goal = goalBar.el;
  const { svg, fit, zoomOut, zoomIn, historyGroup, undo, redo, clear, toolButtons, helpButton, tools, corner, banner, ghost, board, setWarning } = createBoardTop(stage);

  // グラフ(折りたたみ可)。見出し行に「出力」ボタン(左)・測定の結果・開閉ボタン(右端)、その下にグラフ本体の svg
  const errorEl = h('span', { class: 'graph-error' });
  const graphSvg = s('svg', { class: 'graph-svg', role: 'img', 'aria-label': '目標と出力の波形' });
  const toggle = h('button', { class: 'graph-toggle', type: 'button', 'aria-expanded': 'true', 'aria-label': 'グラフを隠す' }, '▾');
  const runButton = h('button', { class: 'btn btn-primary graph-run', type: 'button', disabled: '', title: `${stage.labAudio ? '発音' : '出力'} (${SHORTCUTS.run})` });
  const graphBody = h('div', { class: 'graph-body' }, graphSvg);
  const lab = stage.lab
    ? createLabGraphTools({
        stage, measure: () => measure, getPresent: () => presentBoard(), getName: () => store.getState().save.lab?.currentName ?? '名前なし',
        toast: (t) => banner.toast(t, 8000), outSound: () => labExampleIsSound(store.getState().save.lab?.example), host: () => screen, anchor: () => graph, keepOpen: (t) => graph.contains(t) || corner.contains(t), graphBody, graphSvg, initialMode: labExampleGraphMode(store.getState().save.lab?.example), initialSquare: labExampleXySquare(store.getState().save.lab?.example),
      })
    : null; // 実験室のグラフの表示・拡大・周波数特性・見出しのボタン(T95〜T131)
  const labScope = lab?.scope;
  const puzzleHead = canViewPuzzle(stage)
    ? createPuzzleHeadButtons({ durationS: stage.durationS, refresh: () => measure.refresh(), host: () => screen, anchor: () => graph, keepOpen: (t) => graph.contains(t) || corner.contains(t), graphBody, graphSvg, geometry: () => measure.geometry(), blocked: () => zoom.get() === 'judge' })
    : null; // パズルの面の「表示」「カーソル」(T256)
  const viewScope = labScope ?? puzzleHead?.scope ?? (stage.lesson ? createLabScope(() => measure.refresh(), stage.durationS) : undefined); // 単元の面の凡例の出し隠し。盤を開いている間だけ(T177)
  const csv: LabHeadButtons | null = lab?.csv ?? null;
  // 実験室は見出し行に測定の結果を出さない(値はカーソルやテスターで読む。結果の文字でボタンの段がずれないように)
  const graphInfo = stage.lab ? null : h('div', { class: 'graph-info' }, errorEl);
  const ampSound = showsAmpSound(stage) ? createAmpSoundButtons(stage, () => measure.last(), (t) => banner.toast(t, 8000)) : null; // 音の面の「目標」「出力」の音のボタン(T196)
  const graphHead: HTMLElement = h('div', { class: 'graph-head' }, runButton, graphInfo, csv?.el, puzzleHead?.el, ampSound?.el, toggle);
  // 状態の行: 外れたときの手がかり > テスターの「2 点の差」・案内 > 空。中身がなくても 1 行ぶんの高さを取る
  const statusEl = h('div', { class: 'graph-status', 'aria-live': 'polite' });
  const logic = createLogicPanel(stage); // 論理の面の真理値表(T113)
  const graph: HTMLElement = h('section', { class: 'graph-area' }, graphHead, statusEl, ...(logic ? [logic.el] : []), graphBody);
  const status = createGraphStatus({ row: statusEl, overlayHost: graphBody, area: graph });
  const gtoggle = createGraphToggle(graph, toggle);

  // トレイの場所: 上の端にコストの目安。その下に部品トレイ(部品を選んでいる間も出したまま。操作は盤の上のツールバー)
  const trayEl = h('footer', { class: 'tray' });
  const trayBody = h('div', { class: 'tray-body' });
  const cost = showsCost(stage) ? createCostLine(stage) : null; // 実験室・ブラックボックス・単元の面にコストの目安はない(T72・T106・T179)
  cost?.update(play.history.present);
  trayEl.append(...(cost ? [cost.el] : []), trayBody);

  // 狭い画面では main・side は display: contents で 1 列に並ぶ。広い画面では左に盤、右の列にグラフとトレイ(T34)
  const exampleBar: LabExampleBar | null = stage.lab ? createLabExampleBar(store, () => screen) : null; // 回路例を開いたあとの札(T243)
  // 盤の評価を休ませる理由は 2 つ(つまみをつかんでいる間 T289・部品などをドラッグしている間)。どちらかがあれば休む
  let knobHeld = false;
  let moveHeld = false;
  const applyHold = (): void => evals.hold(knobHeld || moveHeld);
  const livePanel = stage.lab ? createLivePanel({ store, stage, svg, toast: (t) => banner.toast(t, 8000), onKnobDrag: (on) => ((knobHeld = on), applyHold()) }) : null; // 鍵盤のパネル(盤に鍵盤があるときだけ出る。T285)
  // 鍵盤のパネルは盤の後ろ。広い画面では左の列の盤の下に横長で入り(T290)、狭い画面は盤 → パネル → グラフ → トレイの 1 列
  const main = h('div', { class: 'play-main' }, ...(exampleBar ? [exampleBar.el] : []), goal, board, ...(livePanel ? [livePanel.el] : []));
  const side = h('div', { class: 'play-side sheet-dock' }, graph, trayEl);
  const screen: HTMLElement = h('div', { class: stage.lesson ? 'screen play lesson' : 'screen play' }, header, main, side);
  root.append(screen);
  // 実験室だけ: 境界のつまみと全画面(T212)
  const frame = stage.lab ? createLabGraphFrame({ screen, side, graph, graphBody, ensureOpen: () => gtoggle.set(true) }) : null;
  if (frame) graphHead.insertBefore(frame.fullButton, toggle);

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
  const openGoal = (): void => {
    const kit = kitLines(stage); // 部品セットの面は、目標文の下に部品の一覧(T258)
    openInfo('目標', [
      h('p', { class: 'sheet-text' }, stage.goal),
      ...(kit.length === 0 ? [] : [h('h3', { class: 'sheet-kit-head' }, 'このステージの部品'), h('ul', { class: 'sheet-kit' }, ...kit.map((t) => h('li', {}, t)))]),
    ]);
  };
  let hintsShown = 1; // 何段目まで開いたか(T36)。面を出たら戻る
  const showGhost = (): void => (sheet?.close(), ghost.show());
  const hints = (): Node[] => [
    hintBody(stage.hints, hintsShown, (n) => (hintsShown = n), stage.fault ? undefined : showGhost), // 故障の面は置き場所がない(T104)
    hintLessons(store, stage.id, () => saveBoardNow(store, stage.id, presentBoard())), // 単元へ(T145)
  ].filter((n): n is HTMLElement => n !== null);
  hintButton.addEventListener('click', () => openInfo('ヒント', hints(), 'hints'));
  settingsButton?.addEventListener('click', () => openOverlay(() => openLabSettings(screen, store))); // T92
  const reopen = stage.lab ? takeLabSettingsReopen() : null; // 設定を変えて作り直したあとは、設定のシートを開き直す(T274)
  if (reopen) openOverlay(() => openLabSettings(screen, store, reopen.scrollTop));
  filesButton?.addEventListener('click', () => openOverlay(() => openLabFiles(screen, store))); // T94
  examplesButton?.addEventListener('click', () => gotoLabExamples(store)); // T243
  const calcMemory = createCalcMemory(); // 電卓のタブと入力は画面を離れるまで覚える(T187)
  calcButton?.addEventListener('click', () => openOverlay(() => openCalc(screen, calcMemory)));
  // 【見本】解説(クリアしたあとは、いつでもヘッダーから開ける)
  const openExplain = (b: BoardState | null, backLabel: string, onBack: () => void): boolean => {
    const explain = explainOf(stage.id);
    if (!explain) return false;
    const lessons = hintLessons(store, stage.id, () => saveBoardNow(store, stage.id, presentBoard()));
    openOverlay(() => showExplain(screen, { stage, explain, board: b, lessons, backLabel, onBack }));
    return true;
  };
  explainButton.addEventListener('click', () => openExplain(null, '閉じる', () => {}));
  const clears = createClearHandler({ store, stage, screen, openOverlay, openExplain, onCleared: () => (explainButton.hidden = !explainOf(stage.id)) });
  const answer = stage.blackBox && answerButton && measureCount
    ? createAnswerFlow({ box: stage.blackBox, screen, answerButton, countEl: measureCount, openOverlay, onCorrect: (a) => clears.answered(presentBoard(), a) })
    : null; // ブラックボックスの面の「答える」(T106)
  /** 部品カード(初登場の面・トレイの「? 説明」・固定部品のタップ。T62)。 */
  const openCard = (type: PartType): void => openOverlay(() => openPartCard(screen, type));
  helpButton.addEventListener('click', () => openInfo('操作', shortcutHelpBody(), 'help'));
  // 広い画面ではグラフを畳まない(開閉ボタンは CSS で隠す)
  const stopWide = onWideChange((wide) => {
    if (wide && !gtoggle.isOpen()) toggle.click();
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
  const zoom = createZoomToggle(stage, () => (measure.refresh(), puzzleHead?.sync())); // ripple の面だけ「判定区間を拡大」(T35)
  if (zoom.el) graphBody.append(zoom.el);
  const targetToggle = stage.lab || stage.lesson ? undefined : createTargetToggle(() => measure.refresh()); // 目標・許容幅の出し隠し(パズルの面だけ)
  const scopeTool = canScope(stage) ? createScopeTool({ refresh: () => measure.refresh(), setStatus: status.setScope, evaluate: (b) => evals.evaluateNow(b), present: presentBoard }) : null; // オシロ(T257)
  const measure = createMeasureController({
    stage,
    labView: viewScope?.get,
    labRefine: lab?.refine,
    labSweep: lab?.sweep,
    onToggleProbe: viewScope?.toggle,
    onMoveCursor: viewScope?.moveCursor,
    scope: scopeTool ?? undefined,
    targetToggle,
    runButton,
    runLabel: stage.labAudio ? '発音' : undefined,
    infoEl: errorEl,
    onHints: (hints, m, st) => (status.setHints(hints), logic?.update(m ?? null, st ?? 'none')),
    graphSvg,
    graphBody,
    boardSvg: svg,
    lockEls: [header, board, trayEl],
    getZoom: zoom.get,
    zoomButton: zoom.el,
    mode: csv?.mode, // 実験室のグラフの種類(T98・T130)
    getShown: () => drawnBoard ?? presentBoard(),
    onSwitchTime: (t) => boardTime.setSwitchTime(t),
    onPlayback: (v) => (boardTime.setPlayback(v), announcePlayback(v, banner), interaction.setPlayback(v), v && v.phase !== 'first' && v.phase !== 'ended' && labScope?.follow(v.t)), // 拡大の窓のページ送り(T126)
    corner,
    tools,
    tester: toolButtons.testerGroup,
    history: historyGroup,
    getPresent: presentBoard,
    onChange: () => (coach.update(), csv?.sync(), ampSound?.sync(), answer?.measured(), scopeTool?.sync()),
    evaluate: (b) => evals.peek(b),
    ensureGraphOpen: () => {
      if (!gtoggle.isOpen()) toggle.click();
    },
    onPass: clears.pass,
  });
  // はじめの案内(面 1 でまだクリアしていないときだけ。T63)
  const coach = createCoach(
    { stage, svg, banner, runButton, getBoard: presentBoard, hasRun: () => measure.hasRun(), isBusy: () => measure.busy() },
    !isCleared(store.getState().save, stage.id),
  );
  setMeasureHook(() => measure.start(false));
  const voice = stage.labAudio ? createLabVoice({ stage, runButton, measure: () => measure, getPresent: presentBoard, getSettings: () => store.getState().save.lab?.settings, toast: (t) => banner.toast(t, 8000), subscribe: (fn) => store.subscribe(() => fn()) }) : null; // 音響モードの「▶ 発音」(T269)
  // パズルの面は「出力」で電圧の拡大を「全体」に戻す(上下の移動も消える。実験室は変えない)
  if (targetToggle) runButton.addEventListener('click', () => void (targetToggle.show() && measure.refresh()), true); // 「出力」で目標・許容幅を表示に戻す
  if (puzzleHead && viewScope) runButton.addEventListener('click', () => { viewScope.set(resetVolt(viewScope.get())); puzzleHead.sync(); }, true);
  measure.refresh();

  const showEvaluation = (ev: Evaluation): void => {
    measure.refresh(ev);
    setWarning(boardWarningText(ev)); // ショートか火花(T44)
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
    onScopeChange: () => (scopeTool?.changed(), boardTools.sync()),
    onFixedPartTap: openCard,
    onPartCard: openCard, // 動かせる固定部品の「? 説明」(T88)
    onSourceSettings: (id) => { sheet?.close(); sheet = openSourceSheet(screen, store, id); }, // 実験室の信号源・鍵盤の「設定」(T89・T283)
    onRendered: (state) => coach.update(state),
    onMoving: (on) => {
      if (moveHeld === on) return;
      moveHeld = on;
      applyHold();
    },
  });
  coach.update();
  scopeTool?.attach(interaction);
  // テスターの「2 点の差」と案内は状態の行に出す
  const boardTools = attachBoardTools(toolButtons, interaction, status.setTester, () => { if (!measure.playback()) measure.stopFlow(); }, () => scopeTool?.sync()); // 再生の行のテスターは流れを止めない
  tray = mountTray(trayBody, stage, () => store.getState().play?.history.present ?? EMPTY_BOARD, interaction, {
    getSave: () => store.getState().save,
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
  const history = attachHistoryButtons(screen, store, stage, { undo, redo, clear });

  // キー操作: 元に戻す・やり直す・テスター・拡大縮小・回路に合わせる・出力(シートやダイアログが開いている間は効かない)
  const detachKeys = attachPlayKeys({
    // たたんだ結果シート(.peek)は盤とグラフをふさがないので、キーも通す
    isBlocked: () => history.confirming() || measure.busy() || screen.querySelector('.sheet-overlay:not(.peek), .dialog-overlay') !== null,
    playbackActive: () => measure.playback() !== null,
    playback: (k) => measure.playbackKey(k),
    hasSelection: interaction.hasSelection,
    undo: () => {
      if (!stage.fault) undoBoard(store); // 故障の面は履歴で戻さない(T245)
    },
    redo: () => {
      if (!stage.fault) redoBoard(store);
    },
    copy: () => interaction.copy(),
    paste: () => {
      const ok = interaction.paste();
      boardTools.sync();
      return ok;
    },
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
    frame?.destroy();
    banner.destroy(), livePanel?.destroy(), csv?.destroy(), voice?.destroy(), puzzleHead?.destroy(), ampSound?.stop(), lab?.sweep.destroy(), answer?.destroy();
    status.destroy(), goalBar.destroy();
    unsubscribe();
    exampleBar?.destroy();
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
