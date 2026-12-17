// トレイの種類のボタン 1 つ(T82): 記号・名前・右肩の数・右下のコスト・置けない理由。タップ・ドラッグ・長押し・右クリックを受ける。
// まとまり(T120)のボタンは名前がまとまりの名前で、記号はそのとき「置く」仲間のもの。
import { CATALOG, PART_FAMILY_LABELS } from '../board/catalog';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';
import { priceOf } from '../game/economy';
import { h } from './dom';
import type { AvailabilityReason } from './placement';
import type { TrayGroup } from './trayModel';
import { symbolIcon } from './traySymbol';

/** 置けないときに 1 語で添える理由。 */
export const REASON_LABEL: Record<AvailabilityReason, string> = {
  ok: '',
  stageLimit: 'このステージの上限',
  inventory: '在庫にない',
};

const DRAG_START_PX = 8;
const LONG_PRESS_MS = 500;

export interface TrayButtonHandlers {
  /** いま置く品物(ドラッグで使う)。置けない・説明の選択中は null。 */
  key(): ItemKey | null;
  /** タップ(押して離した。キーボードの Enter / Space も)。 */
  onTap(): void;
  /** 長押し・右クリック: この種類の部品カードを開く。 */
  onCard(): void;
  /** トレイからのドラッグ。 */
  onDragStart(): void;
  onDrag(key: ItemKey, phase: 'move' | 'end' | 'cancel', clientX: number, clientY: number): void;
}

export interface TrayButton {
  group: TrayGroup;
  el: HTMLButtonElement;
  /** 右肩の数・理由・選択状態と、記号を出す種類(まとまりは「置く」仲間)を合わせる。 */
  update(count: string, reason: AvailabilityReason, pressed: boolean, shown: PartType): void;
  /** 置けないときに横に揺らす。 */
  shake(): void;
}

/** showCost なら右下に 1 個のコストを数字だけで出す(まとまりは「置く」仲間のもの。値段のない種類は空)。 */
export function createTrayButton(group: TrayGroup, on: TrayButtonHandlers, showCost: boolean): TrayButton {
  const count = h('span', { class: 'tray-type-count' });
  const costEl = h('span', { class: 'tray-type-cost' });
  const reasonEl = h('span', { class: 'tray-reason', hidden: '' });
  let shownType = group.members[0];
  let icon = symbolIcon(shownType);
  const label = group.family ? PART_FAMILY_LABELS[group.family] : CATALOG[shownType].label;
  const el = h(
    'button',
    { class: 'tray-type', type: 'button', 'data-type': shownType, ...(group.family ? { 'data-family': group.family } : {}) },
    h('span', { class: 'tray-type-top' }, reasonEl, count),
    icon,
    h('span', { class: 'tray-type-name' }, label),
    ...(showCost ? [costEl] : []),
  );

  let pid: number | null = null;
  let start = { x: 0, y: 0 };
  let dragKey: ItemKey | null = null;
  let longFired = false;
  let lastCardAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clearTimer = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const openCard = (): void => {
    const now = Date.now();
    if (now - lastCardAt < 800) return; // 長押しと contextmenu の二重
    lastCardAt = now;
    on.onCard();
  };

  const finish = (e: PointerEvent, phase: 'end' | 'cancel'): void => {
    if (e.pointerId !== pid) return;
    pid = null;
    clearTimer();
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (dragKey !== null) {
      const key = dragKey;
      dragKey = null;
      on.onDrag(key, phase, e.clientX, e.clientY);
    } else if (phase === 'end' && !longFired) {
      on.onTap();
    }
  };

  el.addEventListener('pointerdown', (e) => {
    if (pid !== null || e.button !== 0) return;
    pid = e.pointerId;
    start = { x: e.clientX, y: e.clientY };
    dragKey = null;
    longFired = false;
    el.setPointerCapture(e.pointerId);
    timer = setTimeout(() => {
      timer = undefined;
      longFired = true;
      openCard();
    }, LONG_PRESS_MS);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid || longFired) return;
    if (dragKey === null && Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_START_PX) {
      clearTimer();
      const key = on.key();
      if (key === null) return;
      dragKey = key;
      on.onDragStart();
    }
    if (dragKey !== null) on.onDrag(dragKey, 'move', e.clientX, e.clientY);
  });
  el.addEventListener('pointerup', (e) => finish(e, 'end'));
  el.addEventListener('pointercancel', (e) => finish(e, 'cancel'));
  // キーボード操作(Enter / Space)では click だけが来る(detail が 0)
  el.addEventListener('click', (e) => {
    if (e.detail === 0) on.onTap();
  });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    openCard();
  });

  el.addEventListener('animationend', () => el.classList.remove('shake'));

  return {
    group,
    el,
    update(countText, reason, pressed, shown) {
      if (shown !== shownType) {
        shownType = shown;
        const next = symbolIcon(shown);
        icon.replaceWith(next);
        icon = next;
        el.dataset.type = shown;
      }
      count.textContent = countText;
      const price = showCost ? priceOf(shown) : undefined;
      costEl.textContent = price === undefined ? '' : String(price);
      reasonEl.textContent = REASON_LABEL[reason];
      reasonEl.hidden = reason === 'ok';
      el.dataset.reason = reason;
      el.classList.toggle('full', reason === 'stageLimit');
      el.setAttribute('aria-pressed', String(pressed));
      el.setAttribute('aria-label', `${label} ${countText}${price === undefined ? '' : ` コスト ${price}`}${reason === 'ok' ? '' : ` ${REASON_LABEL[reason]}`}`);
    },
    shake() {
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
    },
  };
}
