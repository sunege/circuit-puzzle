// 実験室のグラフの枠: 境界のつまみ(広い画面。右の列の幅・グラフの高さ)と全画面(T212)。
import { h } from '../dom';
import { setGraphIcon } from '../graphIcons';
import { isWide } from '../layout';
import {
  LAB_GRAPH_LAYOUT_KEY,
  clampGraphHeight,
  clampSideWidth,
  fitLabGraphLayout,
  parseLabGraphLayout,
  serializeLabGraphLayout,
} from '../labGraphLayout';
import type { LabGraphLayout } from '../labGraphLayout';

export interface LabGraphFrameOptions {
  screen: HTMLElement;
  /** 右の列と、その中のグラフの区画・本体。 */
  side: HTMLElement;
  graph: HTMLElement;
  graphBody: HTMLElement;
  /** 全画面にするとき、畳んであれば開く。 */
  ensureOpen(): void;
  /** 保存先(既定は localStorage。使えなければ覚えない)。 */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export interface LabGraphFrame {
  /** 見出し行に置く全画面のボタン。 */
  fullButton: HTMLButtonElement;
  destroy(): void;
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createLabGraphFrame(o: LabGraphFrameOptions): LabGraphFrame {
  const { screen, side, graph, graphBody } = o;
  const storage = o.storage === undefined ? defaultStorage() : o.storage;
  const read = (): LabGraphLayout => {
    let raw: string | null = null;
    try {
      raw = storage?.getItem(LAB_GRAPH_LAYOUT_KEY) ?? null;
    } catch {
      raw = null;
    }
    return parseLabGraphLayout(raw, window.innerWidth, window.innerHeight);
  };
  let layout = read();
  const save = (): void => {
    try {
      storage?.setItem(LAB_GRAPH_LAYOUT_KEY, serializeLabGraphLayout(layout));
    } catch {
      // 保存できなくても使える
    }
  };
  // 画面の大きさに収めて CSS の変数にする(保存の値は画面が戻れば生きる)
  const apply = (): void => {
    const fit = fitLabGraphLayout(layout, window.innerWidth, window.innerHeight);
    if (fit.sideWidth === null) screen.style.removeProperty('--side-width');
    else screen.style.setProperty('--side-width', `${fit.sideWidth}px`);
    if (fit.graphHeight === null) screen.style.removeProperty('--lab-graph-h');
    else screen.style.setProperty('--lab-graph-h', `${fit.graphHeight}px`);
  };

  const makeSplit = (cls: string, vertical: boolean, label: string): HTMLElement =>
    h('div', { class: cls, role: 'separator', 'aria-orientation': vertical ? 'vertical' : 'horizontal', 'aria-label': label, title: `${label}(ダブルクリックで元の大きさ)` });
  const splitV = makeSplit('lab-split-v', true, '右の列の幅を変える');
  const splitH = makeSplit('lab-split-h', false, 'グラフの高さを変える');
  screen.insertBefore(splitV, side);
  graph.after(splitH);

  /** つまみのドラッグ。start で始めの大きさ、move で新しい大きさを返す。 */
  const drag = (handle: HTMLElement, start: () => number, next: (startSize: number, dx: number, dy: number) => LabGraphLayout, reset: () => LabGraphLayout): void => {
    handle.addEventListener('pointerdown', (e) => {
      if (!isWide() || e.button !== 0) return;
      e.preventDefault();
      const size = start();
      const x0 = e.clientX;
      const y0 = e.clientY;
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('dragging');
      const move = (m: PointerEvent): void => {
        layout = next(size, m.clientX - x0, m.clientY - y0);
        apply();
      };
      const up = (): void => {
        handle.classList.remove('dragging');
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        save();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    handle.addEventListener('dblclick', () => {
      layout = reset();
      apply();
      save();
    });
  };
  drag(
    splitV,
    () => side.getBoundingClientRect().width,
    (w0, dx) => ({ ...layout, sideWidth: clampSideWidth(w0 - dx, window.innerWidth) }),
    () => ({ ...layout, sideWidth: null }),
  );
  drag(
    splitH,
    () => graphBody.getBoundingClientRect().height,
    (h0, _dx, dy) => ({ ...layout, graphHeight: clampGraphHeight(h0 + dy, window.innerHeight) }),
    () => ({ ...layout, graphHeight: null }),
  );
  apply();
  window.addEventListener('resize', apply);

  // 全画面(ブラウザの全画面 API は使わない。ポップアップ・シートが隠れるため)
  const fullButton = h('button', { class: 'btn graph-icon-btn graph-full-btn', type: 'button', 'data-action': 'graph-full', 'aria-pressed': 'false', 'aria-label': 'グラフを全画面にする', title: 'グラフを全画面にする' });
  setGraphIcon(fullButton, 'full');
  const setFull = (on: boolean): void => {
    if (on) o.ensureOpen();
    graph.classList.toggle('graph-full', on);
    screen.classList.toggle('graph-fullscreen', on);
    fullButton.setAttribute('aria-pressed', String(on));
    fullButton.title = on ? '全画面をやめる' : 'グラフを全画面にする';
    fullButton.setAttribute('aria-label', fullButton.title);
    setGraphIcon(fullButton, on ? 'full-exit' : 'full');
  };
  fullButton.addEventListener('click', () => setFull(!graph.classList.contains('graph-full')));
  // Esc: ポップアップ・シート・ダイアログが開いていればそちらが先(それぞれが閉じる)。なければ全画面をやめる
  const onEsc = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !graph.classList.contains('graph-full')) return;
    if (screen.querySelector('.popover, .sheet-overlay:not(.peek), .dialog-overlay') !== null) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setFull(false);
  };
  window.addEventListener('keydown', onEsc, true);

  return {
    fullButton,
    destroy: () => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('keydown', onEsc, true);
      setFull(false);
    },
  };
}
