import type { BoardState } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import { getTarget } from '../../stages/target';
import { createFlowLayer } from '../board/flowLayer';
import { flowSource } from '../board/flowModel';
import { h } from '../dom';
import { renderGraph, switchMarks } from '../graph';
import { renderXyGraph } from '../graphXy';
import type { GraphZoom } from '../graphRange';
import { TREND_ARROW, TREND_LABEL, canMeasure, headParts, measureHints, measureOutcome, measureStatus, measureTrend, trendTitle } from '../measure';
import type { HeadPart, MeasureHints, MeasureStatus, Measurement, Trend } from '../measure';
import type { PlaybackView } from '../playback';
import type { PlaybackKey } from '../playbackKeys';
import { attachGraphScrub } from './graphScrub';
import { createPlaybackController } from './playbackController';
import { createPotentialController } from './potentialController';
import type { XyToggle } from './xyToggle';

/** 合格したとき、帯を光らせる時間(CSS の band-glow と同じ)。 */
export const GLOW_MS = 600;
/** 合格して掃引が終わってから結果シートを出すまで(帯の光と「一致!」のスタンプを見せる)。 */
export const PASS_HOLD_MS = 1200;
/** reduced-motion のとき、スタンプを見せてから結果へ進むまで。 */
export const PASS_HOLD_REDUCED_MS = 600;

export interface MeasureControllerOptions {
  stage: StageDef;
  /** 「▶ 出力」ボタン。中身(文字と印)はここで作る。 */
  runButton: HTMLButtonElement;
  /** 見出し行の測定結果の欄(1 行に収める)。 */
  infoEl: HTMLElement;
  /** 外れたときの手がかりが変わった(なければ null)。状態の行(graphStatus)に出す。 */
  onHints(hints: MeasureHints | null): void;
  graphSvg: SVGSVGElement;
  /** グラフ本体。演出中にタップすると飛ばす。 */
  graphBody: HTMLElement;
  /** 盤の svg。演出中は .powered を付け(盤の道具を隠す)、配線に電流の流れ(flowLayer)を重ねる。 */
  boardSvg: SVGSVGElement;
  /** 演出中に編集を受け付けない要素(inert にする)。 */
  lockEls: HTMLElement[];
  /** 確定した盤面(履歴の現在値)。 */
  getPresent(): BoardState;
  /** 盤面の評価(同じ盤面ならキャッシュを返してよい)。 */
  evaluate(board: BoardState): Evaluation;
  /** グラフを畳んでいたら開く。 */
  ensureGraphOpen(): void;
  /** 合格した(帯の光と「一致!」を見せたあと)。クリアの記録と結果シートを出す。 */
  onPass(measurement: Measurement): void;
  /** グラフの見せ方(全体 / 判定区間の拡大)。 */
  getZoom(): GraphZoom;
  /** 見せ方の切り替えボタン。演出中は押せなくする。 */
  zoomButton?: HTMLButtonElement | null;
  /** 実験室の XY の切り替え(T98)。 */
  xy?: XyToggle;
  /** 試しの切り替えボタン(T67)。演出中は押せなくする。 */
  liveButton?: HTMLButtonElement | null;
  /** 試し(いまの回路の点線)を出す設定か。 */
  getLive?(): boolean;
  /** 凡例の左端をずらす幅(px。試しの札の右から始める)。 */
  getLiveInset?(): number;
  /** いま盤に出している盤面(調整・移動の途中の仮の盤面を含む)。測定した盤面と同じなら試しの線は出さない。 */
  getShown?(): BoardState;
  /** 回路図のスイッチ記号を描く時刻が変わった(再生の行を出している間は再生の時刻、測定した盤面のままなら観測時間の最後、それ以外は 0。T71・T83)。 */
  onSwitchTime?(t: number): void;
  /** 再生の段階と時刻が変わった(再生の行を閉じた・測定が古くなったら null。T83)。 */
  onPlayback?(view: PlaybackView | null): void;
  /** 盤の右下の隅・道具の行・テスターのボタン(再生の行と入れ替える。T83)。 */
  corner?: HTMLElement | null;
  tools?: HTMLElement | null;
  tester?: HTMLButtonElement | null;
  /** 「出力」を押したときに呼ばれる(はじめの案内が段階を見直す。T63)。 */
  onChange?(): void;
}

export interface MeasureController {
  /** 「出力」を押したときと同じ。animate = false なら演出なしで結果まで進む。 */
  start(animate?: boolean): void;
  /** 演出中なら飛ばして結果へ進む。 */
  skip(): void;
  /** 一度でも「出力」したか(この画面の中だけ)。 */
  hasRun(): boolean;
  /** 最後の測定(盤面と評価。まだなら null)。 */
  last(): Measurement | null;
  /** 最後に測定した盤面(まだなら null)。 */
  measuredBoard(): BoardState | null;
  /** 演出中か(盤の編集・元に戻すなどを止める)。 */
  busy(): boolean;
  /** 盤面の評価が変わった・確定した盤面が変わった・グラフの大きさが変わったときに呼ぶ。ev を渡すと今の盤面の評価を更新する。 */
  refresh(ev?: Evaluation | null): void;
  /** 盤の電流の流れを止める(道具の行のテスターをオンにしたとき。次の「出力」まで戻らない)。 */
  stopFlow(): void;
  /** 再生の行を出している間の段階と時刻(出していなければ null。T83)。 */
  playback(): PlaybackView | null;
  /** 再生のキー操作(T84)。再生の行がない・1 回目の再生や合格の演出の最中は何もしない。 */
  playbackKey(k: PlaybackKey): void;
  /** 盤を描き直したあとに呼ぶ(電流の流れの層が外れていたら付け直す)。 */
  reattach(): void;
  /** 盤面 board のスイッチ記号を描く時刻(再生中なら再生の時刻、測定した盤面なら最後、違えば 0)。 */
  boardTime(board: BoardState): number;
  destroy(): void;
}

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
  let liveSerial = 0; // 試しの線の元の評価が変わるたびに増える(描き直しの判定用)
  const flow = createFlowLayer(opts.boardSvg);
  let flowOn = false;
  const potential = createPotentialController(stage, opts.boardSvg); // 再生の間の電位の色(T85)
  const stopFlow = (): void => {
    flowOn = false;
    flow.stop();
  };
  const stamp = h('div', { class: 'g-stamp', role: 'status' }, '一致!');

  /** 合格か(実験室は判定しない。T72)。 */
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
      flow.freeze(view.phase === 'paused');
      opts.onSwitchTime?.(view.t);
      potential.setView(view);
      opts.onPlayback?.(view);
    },
    onFirstEnd: () => onSweepDone(),
    onClose: () => {
      flow.freeze(false);
      flow.setTime(stage.durationS);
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

  /** 見出し行の項目を 1 行で出す。入りきらなければ短い表記 → 小さい文字 → 省略記号(CSS)の順に詰める。 */
  const renderInfo = (parts: HeadPart[], close: boolean): void => {
    const make = (useShort: boolean): void => {
      infoEl.replaceChildren(
        ...parts.map((p) => {
          const cls = p.ok === null ? 'graph-metric' : p.ok ? 'graph-metric ok' : close ? 'graph-metric ng near' : 'graph-metric ng';
          const t = p.trend;
          const mark = t ? [h('span', { class: `trend ${t.kind}`, title: trendTitle(t) }, useShort ? TREND_ARROW[t.kind] : TREND_LABEL[t.kind])] : [];
          return h('span', { class: cls, title: p.text }, useShort && p.short ? p.short : p.text, ...mark);
        }),
      );
    };
    const overflows = (): boolean => [...infoEl.children].some((c) => c.scrollWidth > c.clientWidth + 1);
    infoEl.classList.remove('tight');
    make(false);
    if (!overflows()) return;
    if (parts.some((p) => p.short)) make(true);
    if (overflows()) infoEl.classList.add('tight'); // 文字を小さくする(それでも入らなければ …)
  };

  const setHead = (text: string | null, status: MeasureStatus): void => {
    if (text !== null) {
      renderInfo([{ text, ok: null }], false);
      opts.onHints(null);
      return;
    }
    const hints = measureHints(stage, measurement, status, trend);
    renderInfo(headParts(stage, measurement, status, trend), hints?.close === true);
    opts.onHints(hints);
  };

  const syncButton = (status: MeasureStatus): void => {
    const blocked = busy() || live === null || live.issues.length > 0;
    runButton.disabled = blocked;
    if (opts.zoomButton) opts.zoomButton.disabled = busy();
    if (opts.liveButton) opts.liveButton.disabled = busy();
    if (opts.xy) opts.xy.el.disabled = busy();
    dot.hidden = status !== 'stale';
    runButton.setAttribute('aria-label', status === 'stale' ? '出力(回路が変わりました)' : '出力');
  };

  /** 試しの線を描くか。オン・グラフが開いている・今の盤面が測定した盤面と違う(同じなら実線と重なるだけ)ときだけ。 */
  const liveShown = (): boolean =>
    live !== null &&
    (opts.getLive?.() ?? false) &&
    graphSvg.clientWidth > 0 &&
    (measurement === null || measurement.board !== (opts.getShown?.() ?? opts.getPresent()));

  /** 縦の点線(時刻を決められる面で、スイッチの timing が変わったら描き直す)。 */
  const markKey = (): string =>
    switchMarks(stage, opts.getShown?.() ?? opts.getPresent())
      .map((m) => `${m.t}${m.label}`)
      .join(',');

  const draw = (trace: 'solid' | 'ghost' | 'reserve', status: MeasureStatus) => {
    const issues = live?.issues ?? [];
    return (opts.xy?.get() ? renderXyGraph : renderGraph)(graphSvg, {
      stage,
      target,
      issues,
      measured: status === 'none' ? null : (measurement?.evaluation ?? null),
      trace,
      live: trace !== 'reserve' && liveShown() ? live : null,
      legendLeft: opts.getLiveInset?.() ?? 0,
      board: opts.getShown?.() ?? opts.getPresent(),
      zoom: opts.getZoom(),
      legendReserve: (opts.zoomButton ?? (opts.xy?.get() ? null : opts.xy?.el))?.offsetWidth ?? 0,
    });
  };

  const refresh = (ev?: Evaluation | null, force = false): void => {
    if (ev !== undefined && ev !== live) {
      live = ev;
      liveSerial++;
    }
    const status = measureStatus(measurement, opts.getPresent());
    if (busy()) {
      syncButton(status);
      return;
    }
    if (status !== 'fresh') deactivate();
    opts.onSwitchTime?.(playback.view()?.t ?? (status === 'fresh' ? stage.durationS : 0));
    if (flowOn) {
      if (status === 'fresh') {
        potential.reattach();
        flow.reattach();
      } else stopFlow();
    }
    const probeN = (measurement?.evaluation ?? live)?.probes.length ?? 0;
    if (probeN > 0) opts.xy?.setCount(probeN);
    const key = [status, version, opts.getZoom(), opts.xy?.get() ?? false, (live?.issues ?? []).join('|'), graphSvg.clientWidth, graphSvg.clientHeight, liveShown() ? liveSerial : 0, markKey()].join(':');
    if (force || key !== lastKey) {
      lastKey = key;
      playback.redrawn(draw(status === 'fresh' ? 'solid' : 'ghost', status));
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
    startFlow(measurement);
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
      if (flowOn) flow.reattach();
    },
    boardTime: (b) => (measurement?.board === b ? (playback.view()?.t ?? stage.durationS) : 0),
    destroy: () => {
      detachScrub();
      flow.destroy();
      potential.destroy();
      playback.destroy();
      window.clearTimeout(holdTimer);
      holdTimer = 0;
      stamp.remove();
    },
  };
}
