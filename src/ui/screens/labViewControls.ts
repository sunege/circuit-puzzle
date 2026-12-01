// 実験室のグラフの「表示」ボタンとポップアップ(時間・電圧の拡大。T126)、グラフの上のマウスホイール。
import { h } from '../dom';
import type { GraphGeometry } from '../graph';
import { formatDiv, panTime, selectableTimeDivs, timeWindow, VOLT_DIVS, zoomTime, zoomVolt } from '../labView';
import type { LabGraphView } from '../labView';
import { openPopover } from '../popover';
import type { Popover } from '../popover';
import { xToTime } from '../playback';
import type { LabRefine } from './labRefine';
import type { LabScope } from './labScope';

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
  isXy(): boolean;
  /** 再生の行の時刻(出ていなければ null)。時間の [＋] の中心。 */
  playTime(): number | null;
  /** 直前に描いたグラフ(まだなら null)。 */
  geometry(): GraphGeometry | null;
  /** 拡大した区間を細かく計算し直す(T129)。 */
  refine?: LabRefine;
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
  const el = h('button', { class: 'btn graph-view-btn', type: 'button', 'data-action': 'lab-view', 'aria-expanded': 'false', 'aria-haspopup': 'dialog' }, '表示');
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
  const vMinus = btn('−', '電圧を粗く', () => set(zoomVolt(view(), -1, autoSpan())));
  const vPlus = btn('＋', '電圧を細かく', () => set(zoomVolt(view(), 1, autoSpan())));
  const vText = h('span', { class: 'lab-view-value', 'aria-live': 'polite' });
  const reset = h('button', { class: 'btn lab-view-reset', type: 'button' }, '全体に戻す');
  reset.addEventListener('click', () => set({ ...view(), time: null, volt: null }));
  const refineBtn = h('button', { class: 'btn lab-view-refine', type: 'button', 'data-action': 'lab-refine' }, 'この区間を細かく計算');
  refineBtn.hidden = true;
  refineBtn.addEventListener('click', () => o.refine?.run());
  const row = (name: string, ...children: HTMLElement[]): HTMLElement =>
    h('div', { class: 'lab-view-row' }, h('span', { class: 'lab-view-name' }, name), ...children);
  const body = h(
    'div',
    { class: 'lab-view-body' },
    row('時間', tMinus, tText, tPlus, h('span', { class: 'lab-view-pan' }, tLeft, tRight)),
    row('電圧', vMinus, vText, vPlus),
    reset,
    refineBtn,
  );

  let pop: Popover | null = null;
  const sync = (): void => {
    el.setAttribute('aria-expanded', String(pop !== null));
    if (!pop) return;
    const v = view();
    const xy = o.isXy();
    const divs = selectableTimeDivs(d);
    tText.textContent = v.time ? formatDiv(v.time.div, 's') : '全体';
    tMinus.disabled = xy || v.time === null;
    tPlus.disabled = xy || divs.length === 0 || (v.time !== null && v.time.div <= divs[0] * (1 + 1e-9));
    tLeft.disabled = xy || v.time === null;
    tRight.disabled = xy || v.time === null;
    vText.textContent = v.volt ? formatDiv(v.volt.div, 'V') : '自動';
    vMinus.disabled = v.volt === null;
    vPlus.disabled = v.volt !== null && v.volt.div <= VOLT_DIVS[0] * (1 + 1e-9);
    reset.disabled = v.time === null && v.volt === null;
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
    if (!geom || geom.xy === true || o.isXy() || e.ctrlKey) return;
    e.preventDefault();
    acc += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1);
    if (Math.abs(acc) < WHEEL_STEP) return;
    const dir = acc < 0 ? 1 : -1;
    acc = 0;
    const win = geom.win ?? { t0: 0, t1: d };
    const t = xToTime(e.clientX - o.graphSvg.getBoundingClientRect().left, geom.xAt, d);
    set(zoomTime(view(), dir, d, Math.min(win.t1, Math.max(win.t0, t))));
  };
  o.graphBody.addEventListener('wheel', onWheel, { passive: false });

  return {
    el,
    sync,
    destroy: () => {
      close();
      o.graphBody.removeEventListener('wheel', onWheel);
    },
  };
}
