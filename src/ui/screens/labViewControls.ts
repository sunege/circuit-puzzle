// 実験室のグラフの「表示」ボタンとポップアップ(時間・電圧の拡大。T126)、グラフの上のマウスホイール。
import type { BoardState } from '../../board/model';
import { h } from '../dom';
import { setGraphIcon } from '../graphIcons';
import type { GraphGeometry } from '../graph';
import { holdRepeat } from '../holdRepeat';
import { FFT_SPANS, formatDiv, panTime, selectableTimeDivs, shiftVolt, showBits, timeWindow, VOLT_DIVS, XY_HALF_DEFAULT, XY_HALVES, zoomTime, zoomVolt, zoomXyHalf } from '../labView';
import type { GraphMode, LabGraphView } from '../labView';
import { openPopover } from '../popover';
import type { Popover } from '../popover';
import { xToTime } from '../playback';
import type { LabRefine } from './labRefine';
import type { LabScope } from './labScope';
import { createBodeControls } from './labBodeControls';
import { createLabChControls } from './labChControls';
import type { LabSweep } from './labSweep';

export interface LabViewControlsOptions {
  scope: LabScope;
  durationS: number;
  /** ポップアップを出す入れ物(位置の基準になる要素)。 */
  host(): HTMLElement;
  /** ポップアップを上下に並べる相手(グラフの区画)。 */
  anchor(): HTMLElement;
  /** この中の pointerdown ではポップアップを閉じない(グラフ・再生の行)。 */
  keepOpen(target: Node): boolean;
  /** マウスホイールを受けるグラフ本体と、x の原点の svg。 */
  graphBody: HTMLElement;
  graphSvg: SVGSVGElement;
  /** 今のグラフの種類(T130)。 */
  mode(): GraphMode;
  /** 再生の行の時刻(出ていなければ null)。時間の [＋] の中心。 */
  playTime(): number | null;
  /** 直前に描いたグラフ(まだなら null)。 */
  geometry(): GraphGeometry | null;
  /** 拡大した区間を細かく計算し直す(T129)。 */
  refine?: LabRefine;
  /** 周波数特性(T131)。 */
  sweep?: LabSweep;
  /** いまの盤(「論理値」の自動の判定。実験室だけ。T388)。 */
  board?(): BoardState;
  /** パズルの面(T256): 「時間」の行・スペクトル・細かく計算は出さず、ホイールの時間の拡大も使わない。 */
  puzzle?: boolean;
  /** 電圧の拡大を今は使えない(判定区間を拡大している間。T256)。「表示」が押せなくなる。 */
  blocked?(): boolean;
}

export interface LabViewControls {
  el: HTMLButtonElement;
  /** 表示の状態・XY が変わった(開いていればポップアップの文字と押せる状態を合わせる)。 */
  sync(): void;
  destroy(): void;
}

/** ホイールの deltaY をこれだけためたら 1 段(マウスは 1 目盛りで約 100、トラックパッドは細かい)。 */
const WHEEL_STEP = 60;

export function createLabViewControls(o: LabViewControlsOptions): LabViewControls {
  const d = o.durationS;
  const el = h('button', { class: 'btn graph-icon-btn graph-view-btn', type: 'button', 'data-action': 'lab-view', 'aria-expanded': 'false', 'aria-haspopup': 'dialog', 'aria-label': '表示(拡大・移動)', title: '表示(拡大・移動)' });
  setGraphIcon(el, 'view');
  const btn = (label: string, aria: string, onClick: () => void): HTMLButtonElement => {
    const b = h('button', { class: 'btn lab-view-step', type: 'button', 'aria-label': aria }, label);
    b.addEventListener('click', onClick);
    return b;
  };
  const view = (): LabGraphView => o.scope.get();
  const set = (v: LabGraphView): void => o.scope.set(v);
  const windowCenter = (): number => {
    const w = timeWindow(view(), d);
    return (w.t0 + w.t1) / 2;
  };
  const autoSpan = (): number => {
    const r = o.geometry()?.yRange;
    return r ? r.hi - r.lo : 10;
  };

  const tMinus = btn('−', '時間を粗く', () => set(zoomTime(view(), -1, d, windowCenter())));
  const tPlus = btn('＋', '時間を細かく', () => set(zoomTime(view(), 1, d, o.playTime() ?? windowCenter())));
  const tLeft = btn('◀', '前の時間へ', () => set(panTime(view(), -1, d)));
  const tRight = btn('▶', '後の時間へ', () => set(panTime(view(), 1, d)));
  const tText = h('span', { class: 'lab-view-value', 'aria-live': 'polite' });
  // 縦横をそろえた XY(T299)では、電圧の [−][＋] が範囲 ±xyHalf を 5 段で変える
  const squareOn = (): boolean => o.mode() === 'xy' && view().xySquare === true;
  const vMinus = btn('−', '電圧を粗く', () => set(squareOn() ? zoomXyHalf(view(), -1) : zoomVolt(view(), -1, autoSpan())));
  const vPlus = btn('＋', '電圧を細かく', () => set(squareOn() ? zoomXyHalf(view(), 1) : zoomVolt(view(), 1, autoSpan())));
  const vText = h('span', { class: 'lab-view-value', 'aria-live': 'polite' });
  const vUp = btn('▲', '上の電圧を見る', () => undefined);
  const vDown = btn('▼', '下の電圧を見る', () => undefined);
  holdRepeat(vUp, () => set(shiftVolt(view(), 1)));
  holdRepeat(vDown, () => set(shiftVolt(view(), -1)));
  const reset = h('button', { class: 'btn lab-view-reset', type: 'button' }, '全体に戻す');
  reset.addEventListener('click', () => set({ ...view(), time: null, volt: null, ch: [null, null], xyHalf: XY_HALF_DEFAULT }));
  const squareBtn = h('button', { class: 'btn lab-view-square', type: 'button', 'data-action': 'xy-square', 'aria-pressed': 'false' }, '縦横をそろえる');
  squareBtn.hidden = true;
  squareBtn.addEventListener('click', () => set({ ...view(), xySquare: !view().xySquare }));
  const bitsBtn = h('button', { class: 'btn lab-view-square', type: 'button', 'data-action': 'lab-bits', 'aria-pressed': 'false' }, '論理値(0・1)');
  bitsBtn.hidden = true;
  bitsBtn.addEventListener('click', () => set({ ...view(), bits: !showBits(view(), o.board?.()) }));
  const refineBtn = h('button', { class: 'btn lab-view-refine', type: 'button', 'data-action': 'lab-refine' }, 'この区間を細かく計算');
  refineBtn.hidden = true;
  refineBtn.addEventListener('click', () => o.refine?.run());
  const row = (name: string, ...children: HTMLElement[]): HTMLElement =>
    h('div', { class: 'lab-view-row' }, h('span', { class: 'lab-view-name' }, name), ...children);
  // スペクトルのときだけ出す設定(T130)
  const choice = <K extends string>(label: string, items: readonly (readonly [K, string])[], set: (k: K) => void): [HTMLElement, [K, HTMLButtonElement][]] => {
    const btns: [K, HTMLButtonElement][] = items.map(([k, text]) => {
      const b = h('button', { class: 'btn lab-view-step lab-view-choice', type: 'button', 'data-value': k }, text);
      b.addEventListener('click', () => set(k));
      return [k, b];
    });
    const r = h('div', { class: 'lab-view-row' }, h('span', { class: 'lab-view-name' }, label), ...btns.map(([, b]) => b));
    r.hidden = true;
    return [r, btns];
  };
  const [freqRow, fAxisBtns] = choice('周波数', [['lin', '線形'], ['log', '対数']] as const, (k) => set({ ...view(), freqAxis: k }));
  const [vAxisRow, vAxisBtns] = choice('縦軸', [['v', 'V'], ['db', 'dB']] as const, (k) => set({ ...view(), vAxis: k }));
  const spanKey = (v: number | null): string => (v === null ? 'all' : String(Math.round(v * 1000)));
  const [spanRow, spanBtns] = choice('区間', FFT_SPANS.map((v) => [spanKey(v), v === null ? '全体' : `${spanKey(v)} ms`] as const), (k) => set({ ...view(), fftSpan: k === 'all' ? null : Number(k) / 1000 })); // T278
  const bodeRows = o.sweep ? createBodeControls(o.scope, o.sweep) : null;
  const voltRow = row('電圧', vMinus, vText, vPlus, h('span', { class: 'lab-view-pan' }, vUp, vDown));
  const chControls = createLabChControls(o.scope, o.mode, o.geometry); // オシロの縦軸(T386)
  const body = h(
    'div',
    { class: 'lab-view-body' },
    ...(bodeRows ? [bodeRows.el] : []),
    ...(o.puzzle ? [] : [row('時間', tMinus, tText, tPlus, h('span', { class: 'lab-view-pan' }, tLeft, tRight))]),
    voltRow,
    ...chControls.rows,
    squareBtn,
    bitsBtn,
    ...(o.puzzle ? [] : [freqRow, vAxisRow, spanRow]),
    reset,
    ...(o.puzzle ? [] : [refineBtn]),
  );

  let pop: Popover | null = null;
  const sync = (): void => {
    const blocked = o.blocked?.() ?? false;
    el.disabled = blocked;
    if (blocked) pop?.close();
    el.setAttribute('aria-expanded', String(pop !== null));
    if (!pop) return;
    const v = view();
    const mode = o.mode();
    const wasVoltHidden = voltRow.hidden;
    voltRow.hidden = mode === 'timing'; // 縦軸は段ごとに自動(T387)
    bitsBtn.hidden = mode !== 'timing'; // 出し隠しは電圧の行と入れ替わるので、置き直しは下の voltRow の判定で足りる
    bitsBtn.setAttribute('aria-pressed', String(showBits(v, o.board?.())));
    bitsBtn.classList.toggle('on', showBits(v, o.board?.()));
    if (chControls.sync() || wasVoltHidden !== voltRow.hidden) pop.reposition();
    const xy = mode !== 'wave'; // 時間の拡大・電圧はスペクトルでは波形の区間・使わない
    const spec = mode === 'spectrum';
    const bode = mode === 'bode';
    if (bodeRows) {
      const wasHidden = bodeRows.el.hidden;
      bodeRows.el.hidden = !bode;
      if (bode) bodeRows.sync();
      if (wasHidden !== !bode || bode) pop.reposition();
    }
    freqRow.hidden = !spec;
    vAxisRow.hidden = !spec;
    spanRow.hidden = !spec;
    fAxisBtns.forEach(([k, b]) => b.setAttribute('aria-pressed', String(v.freqAxis === k)));
    spanBtns.forEach(([k, b]) => b.setAttribute('aria-pressed', String(spanKey(v.fftSpan) === k)));
    vAxisBtns.forEach(([k, b]) => b.setAttribute('aria-pressed', String(v.vAxis === k)));
    const divs = selectableTimeDivs(d);
    tText.textContent = v.time ? formatDiv(v.time.div, 's') : '全体';
    const noTime = mode === 'xy' || mode === 'iv' || bode;
    tMinus.disabled = noTime || v.time === null;
    tPlus.disabled = noTime || divs.length === 0 || (v.time !== null && v.time.div <= divs[0] * (1 + 1e-9));
    tLeft.disabled = noTime || v.time === null;
    tRight.disabled = noTime || v.time === null;
    const wasSquareHidden = squareBtn.hidden;
    squareBtn.hidden = mode !== 'xy';
    if (wasSquareHidden !== squareBtn.hidden) pop.reposition();
    squareBtn.setAttribute('aria-pressed', String(v.xySquare === true));
    squareBtn.classList.toggle('on', v.xySquare === true);
    const square = mode === 'xy' && v.xySquare === true;
    const half = v.xyHalf ?? XY_HALF_DEFAULT;
    vText.textContent = square ? `±${half} V` : v.volt ? formatDiv(v.volt.div, 'V') : '自動';
    vMinus.disabled = square ? half >= XY_HALVES[XY_HALVES.length - 1] : xy || v.volt === null;
    vUp.disabled = xy || v.volt === null;
    vDown.disabled = xy || v.volt === null;
    vPlus.disabled = square ? half <= XY_HALVES[0] : xy || (v.volt !== null && v.volt.div <= VOLT_DIVS[0] * (1 + 1e-9));
    reset.disabled = v.time === null && v.volt === null && v.ch.every((c) => c === null) && (!square || half === XY_HALF_DEFAULT);
    const running = o.refine?.running() ?? false;
    const showRefine = running || (o.refine?.canRefine() ?? false);
    if (refineBtn.hidden === showRefine) {
      refineBtn.hidden = !showRefine;
      pop.reposition();
    }
    refineBtn.disabled = running;
    refineBtn.textContent = running ? '計算中…' : 'この区間を細かく計算';
  };
  const close = (): void => pop?.close();
  el.addEventListener('click', () => {
    if (pop) {
      close();
      return;
    }
    pop = openPopover(o.host(), () => o.anchor().getBoundingClientRect(), body, {
      title: 'グラフの表示',
      className: 'lab-view-pop',
      width: 340,
      ignoreOutside: (t) => el.contains(t) || o.keepOpen(t),
      onClose: () => {
        pop = null;
        sync();
      },
    });
    sync();
    pop.reposition(); // 文字が入って高さが決まってから置き直す
  });

  // マウスホイール: ポインタの時刻を中心に時間を拡大・縮小する(deltaY < 0 で細かく)
  let acc = 0;
  const onWheel = (e: WheelEvent): void => {
    const geom = o.geometry();
    if (!geom || (geom.kind ?? 'wave') === 'xy' || geom.kind === 'iv' || geom.kind === 'bode' || o.mode() === 'xy' || o.mode() === 'iv' || o.mode() === 'bode' || e.ctrlKey) return;
    e.preventDefault();
    acc += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1);
    if (Math.abs(acc) < WHEEL_STEP) return;
    const dir = acc < 0 ? 1 : -1;
    acc = 0;
    const win = geom.win ?? { t0: 0, t1: d };
    const t = geom.kind === 'spectrum' ? (win.t0 + win.t1) / 2 : xToTime(e.clientX - o.graphSvg.getBoundingClientRect().left, geom.xAt, d);
    set(zoomTime(view(), dir, d, Math.min(win.t1, Math.max(win.t0, t))));
  };
  if (!o.puzzle) o.graphBody.addEventListener('wheel', onWheel, { passive: false });

  return {
    el,
    sync,
    destroy: () => {
      close();
      o.graphBody.removeEventListener('wheel', onWheel);
    },
  };
}
