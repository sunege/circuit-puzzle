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
import { availableCount, placedCount, placedItemCount, trayItems, trayTypes, typeLimitReached } from './placement';
import type { AvailabilityReason } from './placement';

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

/** 手持ちの参照とショップへの導線。 */
export interface TrayContext {
  getSave(): SaveData;
  onShop(): void;
}

const DRAG_START_PX = 8;

/** 置けないときに 1 語で添える理由。 */
export const REASON_LABEL: Record<AvailabilityReason, string> = {
  ok: '',
  stageLimit: 'この面の上限',
  inventory: '手持ち不足',
};

export function symbolIcon(type: PartType): SVGSVGElement {
  const tall = type === 'spdt';
  return s(
    'svg',
    { class: 'tray-symbol', viewBox: tall ? '-8 -46 96 92' : '-8 -24 96 48', 'aria-hidden': 'true' },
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

interface Group {
  type: PartType;
  el: HTMLElement;
  head: HTMLElement;
  reason: HTMLElement;
  cardsEl: HTMLElement;
  note: HTMLButtonElement;
  cards: Card[];
  /** いま並べているカードのキー(手持ちが変わったら作り直す)。 */
  signature: string;
}

/**
 * 部品トレイ。その面の limits にある種類ごとのまとまりに、手持ちの品物ごとのカードを並べる。
 * まとまりの見出しに「盤上の数 / 上限」、カードに値と残り「×N」。横にはみ出すと横スクロール。
 */
export function mountTray(
  el: HTMLElement,
  stage: StageDef,
  getBoard: () => BoardState,
  sink: TraySink,
  ctx: TrayContext,
): Tray {
  const groups: Group[] = trayTypes(stage).map((type) => {
    const head = h('span', { class: 'tray-group-count' });
    const reason = h('span', { class: 'tray-reason', hidden: '' });
    const cardsEl = h('div', { class: 'tray-cards' });
    const note = h('button', { class: 'tray-note', type: 'button', hidden: '' }, 'ショップで買えます ›');
    note.addEventListener('click', () => ctx.onShop());
    const groupEl = h(
      'div',
      { class: 'tray-group', 'data-type': type },
      h('div', { class: 'tray-group-head' }, head, reason),
      h('div', { class: 'tray-group-body' }, cardsEl, note),
    );
    return { type, el: groupEl, head, reason, cardsEl, note, cards: [], signature: '' };
  });
  const row = h('div', { class: 'tray-row' }, ...groups.map((g) => g.el));
  // マウスのホイール(縦)でも横にスクロールする
  row.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || row.scrollWidth <= row.clientWidth) return;
      row.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
  el.replaceChildren(row);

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

  const update = (): void => {
    const board = getBoard();
    const save = ctx.getSave();
    const armed = sink.getArmed();
    for (const g of groups) {
      const keys = trayItems(save, stage, g.type);
      const signature = keys.join('|');
      if (signature !== g.signature) {
        g.signature = signature;
        g.cards = keys.map(makeCard);
        g.cardsEl.replaceChildren(...g.cards.map((c) => c.button));
        if (g.cards.length === 0) g.cardsEl.append(h('span', { class: 'tray-empty' }, '持っていません'));
      }
      const limit = stage.limits[g.type] ?? 0;
      const full = typeLimitReached(stage, board, g.type);
      let anyLeft = false;
      for (const c of g.cards) {
        const left = availableCount(stage, board, c.key, save);
        const owned = Math.max(0, ownedCount(save, c.key) - placedItemCount(board, c.key));
        anyLeft ||= left > 0;
        c.count.textContent = `×${owned}`;
        c.button.disabled = left <= 0;
        c.button.classList.toggle('empty', left <= 0);
        c.button.setAttribute('aria-pressed', String(armed === c.key));
        c.button.setAttribute('aria-label', `${CATALOG[g.type].label} ${cardLabel(c.key)} 残り ${owned} 個`);
      }
      const why: AvailabilityReason = anyLeft ? 'ok' : full ? 'stageLimit' : 'inventory';
      const label = CATALOG[g.type].label;
      g.head.textContent = `${label} ${placedCount(board, g.type)} / 上限 ${limit}`;
      g.reason.textContent = REASON_LABEL[why];
      g.reason.hidden = why === 'ok';
      g.el.dataset.reason = why;
      g.el.classList.toggle('full', why === 'stageLimit');
      // 手持ちが尽きて上限に届かない種類は、ショップへ案内する(買える種類だけ)
      g.note.hidden = !(why === 'inventory' && purchasableType(save, g.type, g.cards));
    }
    if (armed && availableCount(stage, board, armed, save) <= 0) sink.setArmed(null);
  };

  update();
  return {
    update,
    destroy() {
      el.replaceChildren();
    },
  };
}

/** その種類の品物をショップで買えるか(並んでいるカードの品物か、その種類の既定の品物で調べる)。 */
function purchasableType(save: SaveData, type: PartType, cards: Card[]): boolean {
  return isPurchasable(save, cards[0]?.key ?? defaultItemKey(type));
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
