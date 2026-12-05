import type { BoardState } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import { getTarget } from '../../stages/target';
import { labCoarseNote } from '../../stages/lab';
import { createBurnMarks } from '../board/burnMarks';
import { createFlowLayer } from '../board/flowLayer';
import { flowSource } from '../board/flowModel';
import { h } from '../dom';
import { renderGraph, switchMarks } from '../graph';
import type { GraphGeometry } from '../graph';
import { showBurnMarksAt } from '../graphMarks';
import { createGraphHCursor } from '../graphHCursor';
import { renderBodeGraph } from '../graphBode';
import { renderSpectrumGraph } from '../graphSpectrum';
import { sweepSources } from '../../stages/labSweep';
import { renderXyGraph } from '../graphXy';
import type { GraphZoom } from '../graphRange';
import type { LabGraphView } from '../labView';
import type { LabRefine } from './labRefine';
import { canMeasure, headParts, measureHints, measureOutcome, measureStatus, measureTrend } from '../measure';
import type { MeasureHints, MeasureStatus, Measurement, Trend } from '../measure';
import type { PlaybackView } from '../playback';
import type { PlaybackKey } from '../playbackKeys';
import { attachGraphScrub } from './graphScrub';
import { renderHead } from './measureHead';
import { createPlaybackController } from './playbackController';
import { createPotentialController } from './potentialController';
import { inputSeries } from '../graphInput';
import { isLiveOn, toggleLiveOn } from './liveState';
import type { MeasureController, MeasureControllerOptions } from './measureTypes';

/** 合格したとき、帯を光らせる時間(CSS の band-glow と同じ)。 */
export const GLOW_MS = 600;
/** 合格して掃引が終わってから結果シートを出すまで(帯の光と「一致!」のスタンプを見せる)。 */
export const PASS_HOLD_MS = 1200;
/** reduced-motion のとき、スタンプを見せてから結果へ進むまで。 */
export const PASS_HOLD_REDUCED_MS = 600;

export type { MeasureController, MeasureControllerOptions } from './measureTypes';

/** 描き直しの判定に使う、実験室の表示の状態の文字列(T125・T126)。 */
const RENDERERS = { wave: renderGraph, xy: renderXyGraph, spectrum: renderSpectrumGraph, bode: renderBodeGraph } as const;

const labViewKey = (v: LabGraphView | undefined): string => (v ? `${v.mode}${v.freqAxis}${v.vAxis}${v.sweepInput}${v.sweepRange}${v.bodeAxis}${v.bodePhase}/${v.hidden.join('')}/${v.hiddenCurrents.join(',')}/${v.time ? `${v.time.center},${v.time.div}` : ''}/${v.volt?.div ?? ''}/${v.cursors.length}` : '');

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 「出力」で測定し、結果を見せる流れ(測定前のグラフ・演出・合格の光・前回の線)を受け持つ。 */
export function createMeasureController(opts: MeasureControllerOptions): MeasureController {
  const { stage, runButton, infoEl, graphSvg } = opts;
  const target = getTarget(stage);

  const dot = h('span', { class: 'run-dot', hidden: '', 'aria-hidden': 'true' });
  runButton.replaceChildren('▶ 出力', dot);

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
  const hcursor = createGraphHCursor(graphSvg, { onMove: (i, v) => opts.onMoveCursor?.(i, v) }); // 実験室の水平カーソル(T127)
  const flow = createFlowLayer(opts.boardSvg);
  const burns = createBurnMarks(opts.boardSvg); // 焼けた部品の印(T102)
  let burnsOn = false;
  let inputHidden = true; const inputs = inputSeries(stage); // 音の面の「入力」の線(初めは隠す。この面を開いている間だけ)
  let previousHidden = false; // 「直前の出力」を凡例で隠している(この面を開いている間だけ。測定しても保つ)
  let burnT = Infinity; // 盤と同じ時刻。グラフの焼けた印を出すかどうか(T136)
  let flowOn = false;
  const potential = createPotentialController(stage, opts.boardSvg); // 再生の間の電位の色(T85)
  const stopFlow = (): void => {
    flowOn = false;
    flow.stop();
  };
  const stamp = h('div', { class: 'g-stamp', role: 'status' }, '一致!');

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
    reduced: reducedMotion(),
    onTime: (view) => {
      flow.setTime(view.t);
      burns.setTime(view.t);
      setBurnTime(view.t);
      opts.onSwitchTime?.(view.t);
      potential.setView(view);
      opts.onPlayback?.(view);
    },
    onFirstEnd: () => onSweepDone(),
    onClose: () => {
      flow.setTime(stage.durationS);
      burns.setTime(stage.durationS);
      setBurnTime(stage.durationS);
      potential.stop();
      opts.onSwitchTime?.(stage.durationS);
      opts.onPlayback?.(null);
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
    dot.hidden = status !== 'stale';
    runButton.setAttribute('aria-label', status === 'stale' ? '出力(回路が変わりました)' : '出力');
  };

  /** 試しの線を出せるか。グラフが開いている・今の盤面が測定した盤面と違う(同じなら実線と重なるだけ)ときだけ。凡例の「いまの回路」もこのときだけ出る。 */
  const liveAvailable = (): boolean =>
    live !== null &&
    graphSvg.clientWidth > 0 &&
    (measurement === null || measurement.board !== (opts.getShown?.() ?? opts.getPresent()));
  /** 試しの線を描くか(出せる・凡例の「いまの回路」がオン)。 */
  const liveShown = (): boolean => liveAvailable() && isLiveOn();

  /** 縦の点線(時刻を決められる面で、スイッチの timing が変わったら描き直す)。 */
  const markKey = (): string =>
    switchMarks(stage, opts.getShown?.() ?? opts.getPresent())
      .map((m) => `${m.t}${m.label}`)
      .join(',');

  const refine = (): LabRefine | undefined => opts.labRefine;
  /** 実験室のグラフの左下の注意(細かく計算した区間 > 粗い計算の注意。T124・T129)。 */
  const labNote = (status: MeasureStatus): string | undefined => {
    const fine = status === 'fresh' ? refine()?.note() : null;
    if (fine) return fine;
    const coarse = labCoarseNote(stage.durationS, opts.getShown?.() ?? opts.getPresent(), stage.labDtFixed ? stage.dtS : undefined);
    if (!coarse) return undefined;
    return refine()?.canRefine() ? `${coarse}。拡大中は 表示 → この区間を細かく計算` : coarse;
  };

  const setBurnTime = (t: number): void => {
    burnT = t;
    showBurnMarksAt(graphSvg, t);
  };

  const draw = (trace: 'solid' | 'ghost' | 'reserve', status: MeasureStatus): GraphGeometry => {
    // 凡例の項目に焦点があれば、描き直したあとに戻す(T133)
    const active = document.activeElement;
    const focusProbe = active instanceof Element && graphSvg.contains(active) ? active.closest('.g-legend-item')?.getAttribute('data-probe') : null;
    const g = drawGraph(trace, status);
    if (focusProbe != null) graphSvg.querySelector<SVGElement>(`.g-legend-item[data-probe="${focusProbe}"]`)?.focus();
    return g;
  };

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
    const issues = live?.issues ?? [];
    geometry = (RENDERERS[opts.mode?.get() ?? 'wave'])(graphSvg, {
      stage,
      target,
      issues,
      measured: status === 'none' ? null : (measurement?.evaluation ?? null),
      trace,
      live: trace !== 'reserve' && liveAvailable() ? live : null,
      hideLive: !isLiveOn(),
      onToggleLive: toggleLive,
      board: opts.getShown?.() ?? opts.getPresent(),
      zoom: opts.getZoom(),
      note: stage.lab ? labNote(status) : undefined,
      refined: stage.lab && status === 'fresh' ? refine()?.current() : undefined,
      bode: stage.lab ? opts.labSweep?.input() : undefined,
      labView: opts.labView?.(), // 実験室と、単元の面の凡例の出し隠し(T177)
      onToggleProbe: opts.onToggleProbe,
      inputLine: inputs ? { series: inputs, hidden: inputHidden, toggle: toggleInput } : undefined,
      hidePrevious: previousHidden,
      onTogglePrevious: stage.lab ? undefined : togglePrevious,
      legendReserve: opts.zoomButton?.offsetWidth ?? 0,
    });
    showBurnMarksAt(graphSvg, burnT);
    if (stage.lab) hcursor.show(geometry, opts.labView?.().cursors ?? []);
    return geometry;
  };

  /** 盤が測定した盤面から変わったら、焼けた・熱い印をすぐ外す(印は測定のとき set、時刻ごとに setTime で付く。T135)。 */
  const syncBurns = (status: MeasureStatus): void => {
    if (status === 'fresh' || !burnsOn) return;
    burnsOn = false;
    burns.clear();
  };

  const refresh = (ev?: Evaluation | null, force = false): void => {
    if (ev !== undefined && ev !== live) {
      live = ev;
      liveSerial++;
    }
    const status = measureStatus(measurement, opts.getPresent());
    syncBurns(status);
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
        burns.reattach();
        flow.reattach();
      } else stopFlow();
    }
    const probeN = (measurement?.evaluation ?? live)?.probes.filter((p) => p.kind === 'voltage').length ?? 0; // XY は電圧の測定点だけ(T183)
    if (probeN > 0) opts.mode?.setCount(probeN);
    if (stage.lab) opts.mode?.setSources(sweepSources(opts.getShown?.() ?? opts.getPresent()).length);
    const key = [status, trace, version, opts.getZoom(), opts.mode?.get() ?? 'wave', (live?.issues ?? []).join('|'), graphSvg.clientWidth, graphSvg.clientHeight, labViewKey(opts.labView?.()), previousHidden, inputHidden, isLiveOn(), liveAvailable() ? liveSerial : 0, markKey(), status === 'fresh' ? (refine()?.key() ?? '') : '', opts.labSweep?.key() ?? ''].join(':');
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
    const next: Measurement = { board: present, evaluation: ev };
    trend = measureTrend(stage, measurement, next);
    measurement = next;
    ran = true;
    opts.onChange?.();
    version++;
    burns.set(ev.burned, ev.hot);
    burnsOn = true;
    startFlow(measurement);
    burns.setTime(animate && !reducedMotion() ? 0 : stage.durationS);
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
      opts.ensureGraphOpen();
      lock(true);
      refresh(undefined, true);
      holdPass(PASS_HOLD_REDUCED_MS);
      return;
    }
    opts.ensureGraphOpen();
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
    skip,
    busy,
    last: () => measurement,
    geometry: () => geometry,
    measuredBoard: () => measurement?.board ?? null,
    hasRun: () => ran,
    refresh: (ev) => refresh(ev),
    stopFlow,
    playback: () => playback.view(),
    playbackKey: (k) => {
      if (!busy()) playback.key(k);
    },
    reattach: () => {
      potential.reattach(); // 電流の破線より下に入れるので先
      burns.reattach();
      if (flowOn) flow.reattach();
    },
    boardTime: (b) => (measurement?.board === b ? (playback.view()?.t ?? stage.durationS) : 0),
    destroy: () => {
      detachScrub();
      hcursor.hide();
      flow.destroy();
      burns.clear();
      potential.destroy();
      playback.destroy();
      window.clearTimeout(holdTimer);
      holdTimer = 0;
      stamp.remove();
    },
  };
}
