import { CATALOG } from '../board/catalog';
import { defaultItemKey, formatValue, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType } from '../board/model';
import { isPurchasable, ownedCount } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { symbolShapes } from './board/symbols';
import { s } from './board/svg';
import { h } from './dom';
import { availableCount, placedItemCount, trayItems, trayTypes } from './placement';
import type { AvailabilityReason } from './placement';
import { openPopover } from './popover';
import type { Popover } from './popover';
import { openTrayBuy } from './trayBuy';
import type { TrayBuy } from './trayBuy';
import { initialTrayType, tabCountText, trayTypeReason } from './trayModel';

/** トレイが盤面の操作側へ知らせる窓口(盤面の interaction が実装する)。品物のキーで受け渡す。 */
export interface TraySink {
  getArmed(): ItemKey | null;
  /** 「トレイをタップ → 盤面をタップ」で置くときの選択状態。null で解除。 */
  setArmed(key: ItemKey | null): void;
  /** トレイからのドラッグ。end のときの座標で置く。 */
  trayDrag(key: ItemKey, phase: 'move' | 'end' | 'cancel', clientX: number, clientY: number): void;
}

export interface Tray {
  /** 残り個数・選択状態を描き直す。盤面の履歴・手持ち・選択状態が変わったときに呼ぶ。 */
  update(): void;
  destroy(): void;
}

/** 手持ちの参照と、トレイからの売り買い(T40)。 */
export interface TrayContext {
  getSave(): SaveData;
  /** n 個買う(n > 0)か売る(n < 0)。 */
  trade(key: ItemKey, n: number): void;
  /** 「＋ 買う」のポップアップを重ねる要素(play の画面)。 */
  popoverHost: HTMLElement;
  /** 「? 説明」: 選んでいるタブの種類の部品カードを開く(T62)。 */
  openCard(type: PartType): void;
}

const DRAG_START_PX = 8;

/** 置けないときに 1 語で添える理由。 */
export const REASON_LABEL: Record<AvailabilityReason, string> = {
  ok: '',
  stageLimit: 'この面の上限',
  inventory: '手持ち不足',
};

export function symbolIcon(type: PartType): SVGSVGElement {
  const tall = type === 'spdt' || type === 'npn' || type === 'pot';
  // オペアンプは out が (120, 0) まで、三角形が ±56 まであるので広く取る
  const viewBox = type === 'opamp' ? '-8 -60 136 120' : tall ? '-8 -46 96 92' : '-8 -24 96 48';
  return s(
    'svg',
    { class: 'tray-symbol', viewBox, 'aria-hidden': 'true' },
    s('g', { class: 'part' }, ...symbolShapes(type)),
  );
}

/** 品物のカードに出す名前(値のある種類は値「10 kΩ」、ない種類は部品名)。 */
function cardLabel(key: ItemKey): string {
  const item = parseItemKey(key);
  if (!item) return key;
  return item.value === undefined ? CATALOG[item.type].label : formatValue(item.type, item.value);
}

interface Card {
  key: ItemKey;
  button: HTMLButtonElement;
  count: HTMLElement;
}

interface Tab {
  type: PartType;
  button: HTMLButtonElement;
  count: HTMLElement;
  reason: HTMLElement;
}

/** マウスのホイール(縦)でも横にスクロールする。 */
function wheelToHorizontal(el: HTMLElement): void {
  el.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || el.scrollWidth <= el.clientWidth) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
}

/** 行の両端に重ねる ‹ › ボタン(`.tray-scroll`)と、続きがあることを示すぼかし。広い画面では折り返すので出ない。 */
function createScroller(scrollEl: HTMLElement, className: string): { el: HTMLElement; refresh(): void; destroy(): void } {
  const mk = (dir: -1 | 1): HTMLButtonElement => {
    const b = h(
      'button',
      { class: `tray-scroll ${dir < 0 ? 'left' : 'right'}`, type: 'button', 'aria-label': dir < 0 ? '左へ' : '右へ', hidden: '' },
      dir < 0 ? '‹' : '›',
    );
    b.addEventListener('click', () => scrollEl.scrollBy({ left: dir * scrollEl.clientWidth * 0.8, behavior: 'smooth' }));
    return b;
  };
  const left = mk(-1);
  const right = mk(1);
  const el = h('div', { class: `tray-scroller ${className}` }, scrollEl, left, right);
  const refresh = (): void => {
    const max = scrollEl.scrollWidth - scrollEl.clientWidth;
    const moreL = max > 1 && scrollEl.scrollLeft > 1;
    const moreR = max > 1 && scrollEl.scrollLeft < max - 1;
    left.hidden = !moreL;
    right.hidden = !moreR;
    scrollEl.classList.toggle('more-left', moreL);
    scrollEl.classList.toggle('more-right', moreR);
  };
  scrollEl.addEventListener('scroll', refresh, { passive: true });
  window.addEventListener('resize', refresh);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(refresh).observe(scrollEl);
  return { el, refresh, destroy: () => window.removeEventListener('resize', refresh) };
}

/**
 * 部品トレイ(T40 でタブに)。1 段目にその面で置ける種類のタブ(右肩に「盤上の数/上限」)、
 * 2 段目に選んだ種類の手持ちの品物のカード(値と残り「×N」)と、最後に「＋ 買う」。はみ出すと横スクロール。
 */
export function mountTray(
  el: HTMLElement,
  stage: StageDef,
  getBoard: () => BoardState,
  sink: TraySink,
  ctx: TrayContext,
): Tray {
  let types = trayTypes(stage, ctx.getSave());
  let active: PartType | null = initialTrayType(ctx.getSave(), stage, getBoard());
  let cards: Card[] = [];
  /** いま並べているカードの種類とキー(手持ちかタブが変わったら作り直す)。 */
  let signature = '';
  let buyPop: TrayBuy | null = null;
  let allPop: Popover | null = null;

  const selectType = (type: PartType): void => {
    if (active === type) return;
    active = type;
    buyPop?.close();
    update();
  };

  const makeTab = (type: PartType): Tab => {
    const count = h('span', { class: 'tray-tab-count' });
    const reason = h('span', { class: 'tray-reason', hidden: '' });
    const button = h(
      'button',
      { class: 'tray-tab', type: 'button', role: 'tab', 'data-type': type },
      symbolIcon(type),
      h('span', { class: 'tray-tab-name' }, CATALOG[type].label),
      reason,
      count,
    );
    button.addEventListener('click', () => selectType(type));
    return { type, button, count, reason };
  };
  let tabs: Tab[] = types.map(makeTab);
  const tabRow = h('div', { class: 'tray-tabs', role: 'tablist', 'aria-label': '部品の種類' }, ...tabs.map((t) => t.button));
  const tabScroller = createScroller(tabRow, 'tabs-scroller');
  const allButton = h('button', { class: 'tray-all', type: 'button', 'aria-label': '種類の一覧', 'aria-haspopup': 'dialog' }, '▾');
  const tabWrap = h('div', { class: 'tray-tabs-wrap' }, tabScroller.el, allButton);
  const cardsEl = h('div', { class: 'tray-cards', role: 'tabpanel' });
  const buyButton = h(
    'button',
    { class: 'tray-buy', type: 'button', 'aria-expanded': 'false', 'aria-haspopup': 'dialog' },
    h('span', { class: 'tray-buy-plus', 'aria-hidden': 'true' }, '＋'),
    h('span', { class: 'tray-buy-label' }, '買う'),
  );
  const helpButton = h('button', { class: 'tray-help', type: 'button', 'aria-label': '部品の説明' }, '? 説明');
  helpButton.addEventListener('click', () => {
    if (active) ctx.openCard(active);
  });
  const row = h('div', { class: 'tray-row' }, cardsEl, buyButton, helpButton);
  const rowScroller = createScroller(row, 'row-scroller');
  wheelToHorizontal(tabRow);
  wheelToHorizontal(row);
  el.replaceChildren(tabWrap, rowScroller.el);

  /** 選んだタブが見えるようにタブの行をスクロールする。 */
  const revealActive = (): void => {
    const t = tabs.find((x) => x.type === active);
    if (!t) return;
    const left = t.button.offsetLeft - tabRow.offsetLeft;
    const target = left - (tabRow.clientWidth - t.button.offsetWidth) / 2;
    tabRow.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  };

  const openAll = (): void => {
    if (allPop) {
      allPop.close();
      return;
    }
    const save = ctx.getSave();
    const board = getBoard();
    const list = h('div', { class: 'tray-all-list', role: 'listbox', 'aria-label': '部品の種類' });
    for (const type of types) {
      const why = trayTypeReason(save, stage, board, type);
      const b = h(
        'button',
        { class: 'tray-all-item', type: 'button', role: 'option', 'aria-selected': String(type === active) },
        symbolIcon(type),
        h('span', { class: 'tray-all-name' }, CATALOG[type].label),
        h('span', { class: 'tray-all-count' }, `${tabCountText(stage, board, type)}${why === 'ok' ? '' : ` ${REASON_LABEL[why]}`}`),
      );
      b.addEventListener('click', () => {
        allPop?.close();
        selectType(type);
        revealActive();
      });
      list.append(b);
    }
    allPop = openPopover(ctx.popoverHost, () => (allButton.isConnected ? allButton.getBoundingClientRect() : null), list, {
      title: '部品の種類',
      className: 'tray-all-popover',
      width: 260,
      prefer: () => 'above',
      ignoreOutside: (n) => allButton.contains(n),
      onClose: () => {
        allPop = null;
        allButton.classList.remove('open');
        allButton.setAttribute('aria-expanded', 'false');
      },
    });
    allButton.classList.add('open');
    allButton.setAttribute('aria-expanded', 'true');
  };
  allButton.addEventListener('click', openAll);

  const setBuyOpen = (on: boolean): void => {
    buyButton.setAttribute('aria-expanded', String(on));
    buyButton.classList.toggle('open', on);
  };
  buyButton.addEventListener('click', () => {
    if (buyPop) {
      buyPop.close();
      return;
    }
    if (!active) return;
    buyPop = openTrayBuy({
      host: ctx.popoverHost,
      anchor: () => (buyButton.isConnected && !buyButton.hidden ? buyButton.getBoundingClientRect() : null),
      stage,
      type: active,
      save: ctx.getSave,
      board: getBoard,
      trade: ctx.trade,
      ignoreOutside: (t) => buyButton.contains(t),
      onClose: () => {
        buyPop = null;
        setBuyOpen(false);
      },
    });
    setBuyOpen(true);
  });

  const makeCard = (key: ItemKey): Card => {
    const item = parseItemKey(key);
    const count = h('span', { class: 'tray-count' });
    const button = h(
      'button',
      { class: 'tray-item', type: 'button', 'data-key': key },
      symbolIcon(item?.type ?? 'resistor'),
      h('span', { class: 'tray-name' }, cardLabel(key)),
      count,
    );
    attachPointer(button, key, sink);
    return { key, button, count };
  };

  function update(): void {
    const board = getBoard();
    const save = ctx.getSave();
    const armed = sink.getArmed();
    // 手持ちが変わって種類が増減したら、タブの行を作り直す(選んでいた種類が残っていればそのまま)
    const nextTypes = trayTypes(stage, save);
    if (nextTypes.join() !== types.join()) {
      types = nextTypes;
      const old = new Map(tabs.map((t) => [t.type, t]));
      tabs = types.map((type) => old.get(type) ?? makeTab(type));
      tabRow.replaceChildren(...tabs.map((t) => t.button));
      if (active === null || !types.includes(active)) {
        active = initialTrayType(save, stage, board);
        buyPop?.close();
      }
      signature = '';
      allPop?.close();
    }
    for (const t of tabs) {
      const why = trayTypeReason(save, stage, board, t.type);
      t.button.setAttribute('aria-selected', String(t.type === active));
      t.count.textContent = tabCountText(stage, board, t.type);
      t.reason.textContent = REASON_LABEL[why];
      t.reason.hidden = why === 'ok';
      t.button.dataset.reason = why;
      t.button.classList.toggle('full', why === 'stageLimit');
      t.button.setAttribute('aria-label', `${CATALOG[t.type].label} ${t.count.textContent}${why === 'ok' ? '' : ` ${REASON_LABEL[why]}`}`);
    }

    const keys = active ? trayItems(save, stage, active) : [];
    const sig = `${active ?? ''}:${keys.join('|')}`;
    if (sig !== signature) {
      signature = sig;
      cards = keys.map(makeCard);
      cardsEl.replaceChildren(...cards.map((c) => c.button));
      if (active === null) cardsEl.append(h('span', { class: 'tray-empty' }, 'この面は配線だけで解きます'));
      else if (cards.length === 0) cardsEl.append(h('span', { class: 'tray-empty' }, '持っていません'));
    }
    const full = active !== null && trayTypeReason(save, stage, board, active) === 'stageLimit';
    cardsEl.classList.toggle('full', full);
    for (const c of cards) {
      const left = availableCount(stage, board, c.key, save);
      const owned = Math.max(0, ownedCount(save, c.key) - placedItemCount(board, c.key));
      c.count.textContent = `×${owned}`;
      c.button.disabled = left <= 0;
      c.button.classList.toggle('empty', left <= 0);
      c.button.setAttribute('aria-pressed', String(armed === c.key));
      c.button.setAttribute('aria-label', `${active ? CATALOG[active].label : ''} ${cardLabel(c.key)} 残り ${owned} 個`);
    }
    // まだ買えない種類(初登場の面を未クリア)には「＋ 買う」を出さない
    buyButton.hidden = !(active && isPurchasable(save, defaultItemKey(active)));
    if (buyButton.hidden) buyPop?.close();
    buyPop?.update();
    helpButton.hidden = active === null;

    allButton.hidden = types.length === 0;
    tabScroller.refresh();
    rowScroller.refresh();

    if (armed && availableCount(stage, board, armed, save) <= 0) sink.setArmed(null);
  }

  update();
  return {
    update,
    destroy() {
      buyPop?.close();
      allPop?.close();
      tabScroller.destroy();
      rowScroller.destroy();
      el.replaceChildren();
    },
  };
}

/** カードのポインタ操作: タップで選択、動かしたらドラッグ。横の指の動きはトレイのスクロールに任せる。 */
function attachPointer(button: HTMLButtonElement, key: ItemKey, sink: TraySink): void {
  let pid: number | null = null;
  let start = { x: 0, y: 0 };
  let dragging = false;

  const finish = (e: PointerEvent, phase: 'end' | 'cancel'): void => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (button.hasPointerCapture(e.pointerId)) button.releasePointerCapture(e.pointerId);
    if (dragging) {
      dragging = false;
      sink.trayDrag(key, phase, e.clientX, e.clientY);
    } else if (phase === 'end') {
      sink.setArmed(sink.getArmed() === key ? null : key);
    }
  };

  button.addEventListener('pointerdown', (e) => {
    if (pid !== null || e.button !== 0 || button.disabled) return;
    pid = e.pointerId;
    start = { x: e.clientX, y: e.clientY };
    dragging = false;
    button.setPointerCapture(e.pointerId);
  });
  button.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_START_PX) {
      dragging = true;
      sink.setArmed(null);
    }
    if (dragging) sink.trayDrag(key, 'move', e.clientX, e.clientY);
  });
  button.addEventListener('pointerup', (e) => finish(e, 'end'));
  button.addEventListener('pointercancel', (e) => finish(e, 'cancel'));
  // キーボード操作(Enter / Space)では click だけが来る(detail が 0)
  button.addEventListener('click', (e) => {
    if (e.detail === 0) sink.setArmed(sink.getArmed() === key ? null : key);
  });
}
