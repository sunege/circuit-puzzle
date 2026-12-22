// 狭い画面のプレイ画面の配置(T374): 道具を見出しの 1 行にまとめ、編集中のグラフを帯に縮めて盤を広くする。
// 広い画面と単元の面では何もしない(幅の条件が変わったら、ボタンを元の場所へ戻す)。見た目は styles/compact.css。
import { h } from '../dom';
import { isWide, onWideChange } from '../layout';
import { bandGraphSize, nextGraphBig } from './compactModel';
import type { GraphSizeEvent } from './compactModel';
import type { GraphToggle } from './graphToggle';
import type { BoardToolButtons } from './playBoardTools';

export interface CompactPlayOptions {
  /** 単元の面は独自の配置なので使わない。 */
  enabled: boolean;
  screen: HTMLElement;
  graph: HTMLElement;
  graphSvg: SVGSVGElement;
  runButton: HTMLElement;
  toggle: HTMLElement;
  gtoggle: GraphToggle;
  undo: HTMLElement;
  redo: HTMLElement;
  /** 盤の道具の行(「道具」を押したときだけ出す)と、その中のボタン。 */
  tools: HTMLElement;
  toolButtons: BoardToolButtons;
  tray: HTMLElement;
}

export interface CompactPlay {
  /** グラフの大小に関わる出来事を知らせる(広い画面・単元の面では何もしない)。 */
  notify(event: GraphSizeEvent): void;
  /** 道具の入り切りが変わった(「道具」の字と強調を合わせる)。 */
  sync(): void;
  /** 「道具」で開いた行が盤に重なっているか。すぐ閉じる行なので、「全体」はこの行の高さを除かずに合わせる。 */
  toolsOpen(): boolean;
  destroy(): void;
}

/** 編集中のグラフの帯の高さ [px](compact.css の --band-h と同じ)。 */
const BAND_PX = 64;

export function createCompactPlay(o: CompactPlayOptions): CompactPlay {
  const { screen, graph, graphSvg, gtoggle, toolButtons } = o;
  const label = h('span', { class: 'board-tool-label' });
  const more = h('button', { class: 'btn board-tool compact-more', type: 'button', 'aria-expanded': 'false' }, h('span', { class: 'compact-dots', 'aria-hidden': 'true' }, '•••'), label);
  const bar = h('span', { class: 'compact-bar' });
  const moved = [o.undo, o.redo, toolButtons.erase].map((el) => ({ el, parent: el.parentElement, next: el.nextSibling }));
  let on = false;
  let big = false;

  const setOpen = (open: boolean): void => {
    screen.classList.toggle('tools-open', open);
    more.setAttribute('aria-expanded', String(open));
  };
  const setBig = (next: boolean): void => {
    big = next;
    screen.classList.toggle('graph-big', big);
    o.toggle.textContent = big ? '▾' : '▴';
    o.toggle.setAttribute('aria-expanded', String(big));
    o.toggle.setAttribute('aria-label', big ? 'グラフを小さくする' : 'グラフを大きくする');
    if (big) setOpen(false);
  };
  const notify = (event: GraphSizeEvent): void => {
    if (!on) return;
    const next = nextGraphBig(big, event, graph.classList.contains('graph-full'));
    if (next !== big) setBig(next);
  };

  /** オンのままの道具(「道具」の中に隠れるもの。同時に 1 つだけ)。 */
  const active = (): { button: HTMLButtonElement; name: string } | null => {
    const list = [
      { button: toolButtons.tester, name: '測定' },
      { button: toolButtons.scope, name: 'オシロ' },
      { button: toolButtons.probe, name: '測定点' },
      { button: toolButtons.select, name: '範囲' },
    ];
    for (const { button, name } of list) if (button?.getAttribute('aria-pressed') === 'true') return { button, name };
    return null;
  };
  const sync = (): void => {
    const a = active();
    label.textContent = a ? `${a.name}中` : '道具';
    more.classList.toggle('on', a !== null);
    more.setAttribute('aria-label', a ? `${a.name}中(押すとやめる)` : 'ほかの道具');
  };
  sync();

  // 帯には枠の中(波形と縦軸の数字)だけを見せる。凡例の行数で枠の位置が変わるので、描くたびに合わせる
  const fitBand = (): void => {
    const frames = graphSvg.querySelectorAll('.g-frame');
    const svgH = graphSvg.clientHeight;
    if (!on || big || frames.length === 0 || svgH === 0) return;
    const num = (el: Element, name: string): number => Number(el.getAttribute(name));
    const last = frames[frames.length - 1]; // 周波数特性は利得と位相の 2 枠
    const { height, shift } = bandGraphSize(BAND_PX, svgH, num(frames[0], 'y'), num(last, 'y') + num(last, 'height'));
    graph.style.setProperty('--band-svg-h', `${height}px`);
    graph.style.setProperty('--band-shift', `${-shift}px`);
  };
  const drawn = new MutationObserver(fitBand);

  const apply = (): void => {
    const next = o.enabled && !isWide();
    if (next === on) return;
    on = next;
    screen.classList.toggle('compact', on);
    setOpen(false);
    if (on) {
      bar.append(o.undo, o.redo, toolButtons.erase, more);
      o.runButton.after(bar);
      gtoggle.delegate({ isOpen: () => big, set: (open) => { if (open !== big) notify('toggle'); } });
      setBig(graph.classList.contains('graph-full'));
      drawn.observe(graphSvg, { childList: true });
      fitBand();
    } else {
      drawn.disconnect();
      bar.remove();
      for (const m of [...moved].reverse()) m.parent?.insertBefore(m.el, m.next); // 後ろから戻すと、次の兄弟がもう元の場所にある
      screen.classList.remove('graph-big');
      gtoggle.delegate(null);
    }
  };

  more.addEventListener('click', () => {
    const a = active();
    if (a) a.button.click();
    else setOpen(!screen.classList.contains('tools-open'));
  });
  // 拡大縮小と「全体」は続けて押すので開いたまま。ほかは押したら閉じる
  o.tools.addEventListener('click', (e) => {
    const button = e.target instanceof Element ? e.target.closest('button') : null;
    if (button && button.closest('.view-group') === null) setOpen(false);
  });
  o.tray.addEventListener('pointerdown', () => notify('tray'));
  apply();
  const stopWide = onWideChange((wide) => {
    apply();
    if (wide) gtoggle.set(true); // 広い画面ではグラフを畳まない(開閉ボタンは CSS で隠す)
  });

  return {
    notify,
    sync,
    toolsOpen: () => screen.classList.contains('tools-open'),
    destroy() {
      stopWide();
      drawn.disconnect();
    },
  };
}
