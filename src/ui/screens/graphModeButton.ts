// 実験室の「グラフの種類」のボタンとポップアップ(T130。T98 の XY のトグルの後継)。
import type { BoardState } from '../../board/model';
import { sweepSources } from '../../stages/labSweep';
import { h } from '../dom';
import { setGraphIcon } from '../graphIcons';
import { effectiveMode, xyAvailable, GRAPH_MODE_LABELS, modeOnPenChange, modeOnTracerChange } from '../labView';
import type { GraphMode } from '../labView';
import { openPopover } from '../popover';
import type { Popover } from '../popover';
import type { LabViewControlsOptions } from './labViewControls';

export interface GraphModeButton {
  /** 見出し行のボタン `.graph-mode-btn`(今の種類の絵を出す)。 */
  el: HTMLButtonElement;
  /** 今の種類(XY は電圧が 2 つ以上、または電圧 1 つと電流計のときだけ。足りなければ波形)。 */
  get(): GraphMode;
  /** 今の測定点の数を知らせる。 */
  setCount(n: number): void;
  /** 今の電流計の数を知らせる(電圧の測定点が 1 つでも、電流計があれば XY を選べる。T294)。 */
  setCurrents(n: number): void;
  /** 今の信号源の数を知らせる(周波数特性は 1 つ以上のときだけ。T131)。 */
  setSources(n: number): void;
  /** 盤のトレーサーの数を知らせる(I-V はトレーサーがあるときだけ。0 → 1 個以上で I-V に切り替える。T293)。 */
  setTracers(n: number): void;
  /** 盤のペンの数を知らせる(0 → 1 個以上で XY・縦横をそろえるに切り替える。T299)。 */
  setPens(n: number): void;
  /** 表示の状態が変わった(ボタンの絵・ポップアップの印を合わせる)。 */
  sync(): void;
  destroy(): void;
}

/** 実験室の盤の部品の数をボタンに知らせる(信号源・トレーサー・ペン。トレーサー・ペンは 0 → 1 個で I-V・XY に切り替わる。T293・T299)。 */
export function feedBoardCounts(btn: GraphModeButton, board: BoardState): void {
  btn.setSources(sweepSources(board).length);
  btn.setTracers(board.parts.filter((p) => p.type === 'tracer').length);
  btn.setPens(board.parts.filter((p) => p.type === 'pen').length);
}

const MODES: readonly GraphMode[] = ['wave', 'timing', 'xy', 'iv', 'spectrum', 'bode'];

export function createGraphModeButton(o: LabViewControlsOptions): GraphModeButton {
  let count = 0;
  let currents = 0;
  let sources = 0;
  let tracers = 0;
  let pens = 0;
  const el = h('button', { class: 'btn graph-icon-btn graph-mode-btn', type: 'button', 'data-action': 'lab-mode', 'aria-expanded': 'false', 'aria-haspopup': 'dialog', });
  const get = (): GraphMode => effectiveMode(o.scope.get(), count, sources, tracers, currents);
  let pop: Popover | null = null;
  const options = new Map<GraphMode, HTMLButtonElement>();
  const body = h('div', { class: 'lab-mode-body' });
  for (const m of MODES) {
    const b = h('button', { class: 'btn lab-mode-opt', type: 'button', 'data-mode': m }, GRAPH_MODE_LABELS[m]);
    b.addEventListener('click', () => {
      o.scope.set({ ...o.scope.get(), mode: m });
      pop?.close();
    });
    options.set(m, b);
    body.append(b);
  }
  const sync = (): void => {
    setGraphIcon(el, get());
    el.title = `グラフの種類(${GRAPH_MODE_LABELS[get()]})`;
    el.setAttribute('aria-label', el.title);
    el.setAttribute('aria-expanded', String(pop !== null));
    for (const [m, b] of options) {
      b.setAttribute('aria-pressed', String(get() === m));
      b.classList.toggle('on', get() === m);
      b.hidden = m === 'iv' && tracers < 1; // トレーサーがあるときだけ「I-V」を出す
      b.disabled = (m === 'xy' && !xyAvailable(count, currents)) || (m === 'bode' && sources < 1);
      b.title = m === 'xy' && !xyAvailable(count, currents) ? '測定点が 2 つ以上(または電圧 1 つと電流計)のときに選べます' : m === 'bode' && sources < 1 ? '信号源があるときに選べます' : '';
    }
  };
  el.addEventListener('click', () => {
    if (pop) {
      pop.close();
      return;
    }
    pop = openPopover(o.host(), () => o.anchor().getBoundingClientRect(), body, {
      title: 'グラフの種類',
      className: 'lab-mode-pop',
      width: 260,
      ignoreOutside: (t) => el.contains(t) || o.keepOpen(t),
      onClose: () => {
        pop = null;
        sync();
      },
    });
    sync();
    pop.reposition();
  });
  sync();
  return {
    el,
    get,
    setCount(n) {
      if (n === count) return;
      count = n;
      sync();
    },
    setCurrents(n) {
      if (n === currents) return;
      currents = n;
      sync();
    },
    setSources(n) {
      if (n === sources) return;
      sources = n;
      sync();
    },
    setTracers(n) {
      if (n === tracers) return;
      const before = tracers;
      tracers = n;
      o.scope.set(modeOnTracerChange(o.scope.get(), before, n));
      sync();
    },
    setPens(n) {
      if (n === pens) return;
      const before = pens;
      pens = n;
      o.scope.set(modeOnPenChange(o.scope.get(), before, n));
      sync();
    },
    sync,
    destroy: () => pop?.close(),
  };
}
