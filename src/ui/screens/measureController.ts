import type { Evaluation } from '../../stages/evaluate';
import { getTarget } from '../../stages/target';
import { createEventMarks } from '../board/eventMarks';
import { createFlowLayer } from '../board/flowLayer';
import { flowSource } from '../board/flowModel';
import { h } from '../dom';
import { renderGraph } from '../graph';
import type { GraphGeometry } from '../graph';
import { showBurnMarksAt } from '../graphMarks';
import { keepLegendFocus, labGraphNote, labViewKey, reducedMotion, switchMarkKey } from './measureViewKey';
import { canViewPuzzle } from '../puzzleView';
import { createGraphHCursor } from '../graphHCursor';
import { renderBodeGraph } from '../graphBode';
import { renderSpectrumGraph } from '../graphSpectrum';
import { renderIvGraph } from '../graphIv';
import { renderXyGraph } from '../graphXy';
import { renderTimingGraph } from '../graphTiming';
import { feedBoardCounts } from './graphModeButton';
import type { LabRefine } from './labRefine';
import { canMeasure, headParts, measureHints, measureOutcome, measureStatus, measureTrend } from '../measure';
import type { MeasureStatus, Measurement, Trend } from '../measure';
import { attachGraphScrub } from './graphScrub';
import { renderHead } from './measureHead';
import { createPlaybackController } from './playbackController';
import { createPotentialController } from './potentialController';
import { createSpectrumFollow } from './spectrumFollow';
import { inputBand } from '../graphInput';
import { isLiveOn, toggleLiveOn } from './liveState';
import { createTimingToggle } from './timingToggle';
import type { MeasureController, MeasureControllerOptions } from './measureTypes';

/** 合格したとき、帯を光らせる時間(CSS の band-glow と同じ)。 */
export const GLOW_MS = 600;
/** 合格して掃引が終わってから結果シートを出すまで(帯の光と「一致!」のスタンプを見せる)。 */
export const PASS_HOLD_MS = 1200;
/** reduced-motion のとき、スタンプを見せてから結果へ進むまで。 */
export const PASS_HOLD_REDUCED_MS = 600;

export type { MeasureController, MeasureControllerOptions } from './measureTypes';

const RENDERERS = { wave: renderGraph, xy: renderXyGraph, iv: renderIvGraph, spectrum: renderSpectrumGraph, bode: renderBodeGraph, timing: renderTimingGraph } as const;

/** 「出力」で測定し、結果を見せる流れ(測定前のグラフ・演出・合格の光・前回の線)を受け持つ。 */
export function createMeasureController(opts: MeasureControllerOptions): MeasureController {
  const { stage, runButton, infoEl, graphSvg } = opts;
  const target = getTarget(stage);

  const dot = h('span', { class: 'run-dot', hidden: '', 'aria-hidden': 'true' });
  const runLabel = opts.runLabel ?? '出力';
  const runText = document.createTextNode(`▶ ${runLabel}`);
  let runOverride: string | null = null; // 鳴っている間の「■ 止める」など、ボタンの文字を一時的に変えている(T269)
  runButton.replaceChildren(runText, dot);

  let measurement: Measurement | null = null;
  let ran = false;
  let trend: Trend | null = null; // 今の測定と 1 つ前の測定の比べ(この面にいる間だけ)
  let version = 0;
  let live: Evaluation | null = null;
  let holdTimer = 0;
  let skipping = false;
  let lastKey = '';
  let geometry: GraphGeometry | null = null; // 直前に描いたグラフ(実験室の「表示」が使う。T126)
  let liveSerial = 0; // 試しの線の元の評価が変わるたびに増える(描き直しの判定用)
  const hcursor = createGraphHCursor(graphSvg, { onMove: (i, v) => opts.onMoveCursor?.(i, v) }); // 実験室・パズルの水平カーソル(T127・T256)
  const flow = createFlowLayer(opts.boardSvg);
  const marks = createEventMarks(stage, opts.boardSvg); // 焼けた部品の印(T102)と火花
  let marksOn = false;
  let inputHidden = true; const inputs = inputBand(stage); // 音の面の「入力」の線(初めは隠す。この面を開いている間だけ)
  let previousHidden = false; // 「直前の出力」を凡例で隠している(この面を開いている間だけ。測定しても保つ)
  let burnT = Infinity; // 盤と同じ時刻。グラフの焼けた印を出すかどうか(T136)
  let flowOn = false;
  const potential = createPotentialController(stage, opts.boardSvg); // 再生の間の電位の色(T85)
  const stopFlow = (): void => {
    flowOn = false;
    flow.stop();
  };
  const stamp = h('div', { class: 'g-stamp', role: 'status' }, '一致!');
  const timing = createTimingToggle(stage, () => refresh()); // 論理の面の「タイミング | 波形」(T305)
  if (timing) opts.graphBody.append(timing.el);

  /** 合格か(実験室は判定しない。T72。answer の面は judge が合格にしない。T106)。 */
  const passed = (ev: Evaluation): boolean => !stage.lab && measureOutcome(ev) === 'pass';

  const busy = (): boolean => playback.inFirst() || holdTimer !== 0;

  // 再生(T83)。時刻が変わるたびに盤の流れ・スイッチの記号・LED の光(onPlayback)を合わせる
  const playback = createPlaybackController({
    durationS: stage.durationS,
    lab: stage.lab === true,
    graphSvg,
    corner: opts.corner,
    tools: opts.tools,
    tester: opts.tester,
    history: opts.history,
    reduced: reducedMotion(),
    onTime: (view) => {
      flow.setTime(view.t);
      marks.setTime(view.t);
      setBurnTime(view.t);
      opts.onSwitchTime?.(view.t);
      potential.setView(view);
      opts.onPlayback?.(view);
      follow.request(view.t);
    },
    onFirstEnd: () => onSweepDone(),
    onClose: () => {
      flow.setTime(stage.durationS);
      marks.setTime(stage.durationS, true);
      setBurnTime(stage.durationS);
      potential.stop();
      opts.onSwitchTime?.(stage.durationS);
      opts.onPlayback?.(null);
      follow.request(stage.durationS);
      opts.onPlaybackClose?.();
    },
  });
  // スペクトルの区間が時刻のまわりのとき、時刻に合わせて描き直す(T278。1 回目の掃引の間も)
  const follow = createSpectrumFollow({
    active: () => opts.mode?.get() === 'spectrum' && (opts.labView?.().fftSpan ?? null) !== null && measurement !== null && measureStatus(measurement, opts.getPresent()) === 'fresh' && !liveShown() && graphSvg.clientWidth > 0,
    redraw: () => {
      geometry = keepLegendFocus(graphSvg, () => drawGraph('solid', 'fresh'));
      playback.redrawn(geometry);
    },
  });
  /** 測定が古くなったら再生の行を閉じる。 */
  const deactivate = (): void => {
    if (!playback.view()) return;
    playback.deactivate();
    potential.stop();
    opts.onPlayback?.(null);
  };

  const setHead = (text: string | null, status: MeasureStatus): void => {
    if (text !== null) {
      renderHead(infoEl, [{ text, ok: null }], false);
      opts.onHints(null, null, 'none');
      return;
    }
    const hints = measureHints(stage, measurement, status, trend);
    renderHead(infoEl, headParts(stage, measurement, status, trend), hints?.close === true);
    opts.onHints(hints, measurement, status);
  };

  const syncButton = (status: MeasureStatus): void => {
    const blocked = busy() || live === null || live.issues.length > 0;
    runButton.disabled = blocked;
    if (opts.zoomButton) opts.zoomButton.disabled = busy();
    if (opts.mode) opts.mode.el.disabled = busy();
    timing?.setDisabled(busy());
    dot.hidden = status !== 'stale';
    runButton.setAttribute('aria-label', runOverride ?? (status === 'stale' ? `${runLabel}(回路が変わりました)` : runLabel));
  };

  /** 試しの線を出せるか。グラフが開いている・今の盤面が測定した盤面と違う(同じなら実線と重なるだけ)ときだけ。凡例の「いまの回路」もこのときだけ出る。 */
  const liveAvailable = (): boolean =>
    live !== null &&
    graphSvg.clientWidth > 0 &&
    (measurement === null || measurement.board !== (opts.getShown?.() ?? opts.getPresent()));
  /** 試しの線を描くか(出せる・凡例の「いまの回路」がオン)。 */
  const liveShown = (): boolean => liveAvailable() && isLiveOn();

  const refine = (): LabRefine | undefined => opts.labRefine;
  const setBurnTime = (t: number): void => {
    burnT = t;
    showBurnMarksAt(graphSvg, t);
  };

  const draw = (trace: 'solid' | 'ghost' | 'reserve', status: MeasureStatus): GraphGeometry => keepLegendFocus(graphSvg, () => drawGraph(trace, status));

  const toggleLive = (): void => {
    toggleLiveOn();
    refresh();
  };

  const toggleInput = (): void => ((inputHidden = !inputHidden), refresh());

  const togglePrevious = (): void => {
    previousHidden = !previousHidden;
    refresh();
  };

  const drawGraph = (trace: 'solid' | 'ghost' | 'reserve', status: MeasureStatus): GraphGeometry => {
    const scopeLines = opts.scope?.lines(status === 'fresh' && !liveAvailable() ? (measurement?.evaluation ?? null) : live, measurement?.evaluation ?? null); // オシロ(T257): いまの回路の評価から(盤を変えるとすぐ変わる)
    timing?.fit(opts.graphBody, scopeLines);
    geometry = (RENDERERS[timing?.active() ? 'timing' : (opts.mode?.get() ?? 'wave')])(graphSvg, {
      stage,
      target,
      issues: live?.issues ?? [],
      measured: status === 'none' ? null : (measurement?.evaluation ?? null),
      trace,
      live: trace !== 'reserve' && liveAvailable() ? live : null,
      hideLive: !isLiveOn(),
      onToggleLive: toggleLive,
      board: opts.getShown?.() ?? opts.getPresent(),
      zoom: opts.getZoom(),
      note: stage.lab ? labGraphNote(stage, opts.getShown?.() ?? opts.getPresent(), status === 'fresh', refine()) : undefined,
      refined: stage.lab && status === 'fresh' ? refine()?.current() : undefined,
      bode: stage.lab ? opts.labSweep?.input() : undefined,
      timeS: playback.view()?.t ?? stage.durationS, // スペクトルの区間の中心(T278)
      labView: opts.labView?.(), // 実験室と、単元の面の凡例の出し隠し(T177)
      onToggleProbe: opts.onToggleProbe,
      inputLine: inputs ? { band: inputs, hidden: inputHidden, toggle: toggleInput } : undefined,
      targetView: opts.targetToggle?.view(),
      scopeLines,
      hidePrevious: previousHidden,
      onTogglePrevious: stage.lab ? undefined : togglePrevious,
      legendReserve: Math.max(opts.zoomButton?.offsetWidth ?? 0, timing?.el.offsetWidth ?? 0),
    });
    showBurnMarksAt(graphSvg, burnT);
    if (stage.lab || canViewPuzzle(stage)) hcursor.show(geometry, opts.labView?.().cursors ?? []);
    return geometry;
  };

  /** 盤が測定した盤面から変わったら、焼けた・熱い印と火花をすぐ外す(印は測定のとき set、時刻ごとに setTime で付く。T135)。 */
  const syncMarks = (status: MeasureStatus): void => {
    if (status === 'fresh' || !marksOn) return;
    marksOn = false;
    marks.clear();
  };

  const refresh = (ev?: Evaluation | null, force = false): void => {
    if (ev !== undefined && ev !== live) {
      live = ev;
      liveSerial++;
    }
    const status = measureStatus(measurement, opts.getPresent());
    syncMarks(status);
    if (busy()) {
      syncButton(status);
      return;
    }
    // 試しオンで部品・つまみを動かしている間(盤は測定のまま、描いている盤だけ違う)も、盤を変えたあとと同じく
    // 「いまの回路」と「直前の出力」に切り替える(再生の行も閉じる)
    const trace = status === 'fresh' && !liveShown() ? 'solid' : 'ghost';
    if (trace === 'ghost') deactivate();
    opts.onSwitchTime?.(playback.view()?.t ?? (status === 'fresh' ? stage.durationS : 0));
    if (flowOn) {
      if (status === 'fresh') {
        potential.reattach();
        marks.reattach();
        flow.reattach();
      } else stopFlow();
    }
    const probeN = (measurement?.evaluation ?? live)?.probes.filter((p) => p.kind === 'voltage').length ?? 0; // 見出し行・スペクトルは電圧の測定点だけ(T183)
    if (probeN > 0) opts.mode?.setCount(probeN);
    if (probeN > 0) opts.mode?.setCurrents((measurement?.evaluation ?? live)?.probes.filter((p) => p.kind === 'current').length ?? 0); // 電圧 1 つ + 電流計でも XY(T294)
    if (stage.lab && opts.mode) feedBoardCounts(opts.mode, opts.getShown?.() ?? opts.getPresent());
    const key = [status, trace, version, opts.getZoom(), opts.mode?.get() ?? 'wave', (live?.issues ?? []).join('|'), graphSvg.clientWidth, graphSvg.clientHeight, labViewKey(opts.labView?.()), previousHidden, inputHidden, isLiveOn(), liveAvailable() ? liveSerial : 0, switchMarkKey(stage, opts.getShown?.() ?? opts.getPresent()), status === 'fresh' ? (refine()?.key() ?? '') : '', opts.labSweep?.key() ?? '', opts.scope?.key() ?? '', opts.targetToggle?.key() ?? '', timing?.key() ?? ''].join(':');
    if (force || key !== lastKey) {
      lastKey = key;
      playback.redrawn(draw(trace, status));
    }
    setHead(null, status);
    syncButton(status);
  };

  const lock = (on: boolean): void => {
    for (const el of opts.lockEls) el.inert = on;
    opts.boardSvg.classList.toggle('powered', on);
  };

  /** 演出が終わったあと(または演出なしで)結果へ進む。 */
  const conclude = (): void => {
    holdTimer = 0;
    graphSvg.classList.remove('glow');
    stamp.remove();
    lock(false);
    refresh(undefined, true);
    if (measurement && passed(measurement.evaluation)) opts.onPass(measurement);
  };

  const onSweepDone = (): void => {
    refresh(undefined, true);
    if (!measurement) return;
    if (skipping || !passed(measurement.evaluation)) {
      skipping = false;
      conclude();
      return;
    }
    holdPass(PASS_HOLD_MS);
  };

  /** 合格: 帯を光らせ「一致!」を出して、ms だけ待ってから結果へ進む(グラフのタップで飛ばせる)。 */
  const holdPass = (ms: number): void => {
    graphSvg.classList.add('glow');
    opts.graphBody.append(stamp);
    holdTimer = window.setTimeout(conclude, ms);
    syncButton('fresh');
  };

  /** 測定した盤面の電流の元を作って、盤に流れを出す(時刻ごとの電流は setTime でその場で求める)。 */
  const startFlow = (m: Measurement): void => {
    const source = flowSource(stage, m.board, m.evaluation);
    flow.stop();
    flowOn = source !== null;
    if (source) flow.show(source);
    potential.begin(m, source);
  };

  const start = (animate = true): void => {
    if (busy()) return;
    const present = opts.getPresent();
    const ev = opts.evaluate(present);
    if (!canMeasure(ev)) return;
    opts.ensureGraphOpen();
    const next: Measurement = { board: present, evaluation: ev };
    trend = measureTrend(stage, measurement, next);
    measurement = next;
    ran = true;
    opts.onChange?.();
    version++;
    marks.set(present, ev);
    marksOn = true;
    startFlow(measurement);
    marks.setTime(animate && !reducedMotion() ? 0 : stage.durationS);
    setBurnTime(animate && !reducedMotion() ? 0 : stage.durationS);
    if (!animate) {
      playback.begin(null);
      conclude();
      return;
    }
    if (reducedMotion()) {
      // 演出なしで線を描き、合格ならスタンプを動かさずに出して少し待つ
      playback.begin(null);
      if (!passed(ev)) {
        conclude();
        return;
      }
      lock(true);
      refresh(undefined, true);
      holdPass(PASS_HOLD_REDUCED_MS);
      return;
    }
    lock(true);
    setHead('測定中…', 'fresh');
    playback.begin(draw('reserve', 'fresh'));
    syncButton('fresh');
  };

  const skip = (): void => {
    if (holdTimer) {
      window.clearTimeout(holdTimer);
      conclude();
    } else if (playback.inFirst()) {
      skipping = true;
      playback.skipFirst();
    }
  };

  runButton.addEventListener('click', () => start(true));
  opts.graphBody.addEventListener('click', skip);
  // 1 回目の再生のあと、グラフをなぞって時刻を動かす(T84)
  const detachScrub = attachGraphScrub({
    body: opts.graphBody,
    svg: graphSvg,
    canScrub: () => !busy() && playback.view() !== null,
    timeAtX: playback.timeAtX,
    seekTo: playback.seekTo,
  });

  return {
    start,
    setRunText(text) {
      runOverride = text;
      runText.data = text ?? `▶ ${runLabel}`;
      runButton.setAttribute('aria-label', text ?? runLabel);
    },
    skip,
    busy,
    last: () => measurement,
    geometry: () => geometry,
    measuredBoard: () => measurement?.board ?? null,
    hasRun: () => ran,
    refresh: (ev) => refresh(ev),
    stopFlow,
    playback: () => playback.view(),
    seekPlayback: (t) => playback.seekTo(t),
    playbackKey: (k) => {
      if (!busy()) playback.key(k);
    },
    reattach: () => {
      potential.reattach(); // 電流の破線より下に入れるので先
      marks.reattach();
      if (flowOn) flow.reattach();
    },
    boardTime: (b) => (measurement?.board === b ? (playback.view()?.t ?? stage.durationS) : 0),
    destroy: () => {
      follow.cancel();
      detachScrub();
      hcursor.hide();
      flow.destroy();
      marks.clear();
      potential.destroy();
      playback.destroy();
      window.clearTimeout(holdTimer);
      holdTimer = 0;
      stamp.remove();
      timing?.el.remove();
    },
  };
}
