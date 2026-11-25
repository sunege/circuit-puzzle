import { CATALOG } from '../board/catalog';
import type { BoardState, PartType } from '../board/model';
import { defaultItemKey } from '../board/items';
import { isPurchasable, ownedTypeCount } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { symbolShapes } from './board/symbols';
import { s } from './board/svg';
import { h } from './dom';
import { availabilityReason, availableCount, trayTypes } from './placement';
import type { AvailabilityReason } from './placement';

/** トレイが盤面の操作側へ知らせる窓口(盤面の interaction が実装する)。 */
export interface TraySink {
  getArmed(): PartType | null;
  /** 「トレイをタップ → 盤面をタップ」で置くときの選択状態。null で解除。 */
  setArmed(type: PartType | null): void;
  /** トレイからのドラッグ。end のときの座標で置く。 */
  trayDrag(type: PartType, phase: 'move' | 'end' | 'cancel', clientX: number, clientY: number): void;
}

export interface Tray {
  /** 残り個数・選択状態を描き直す。盤面の履歴が変わったとき、選択状態が変わったときに呼ぶ。 */
  update(): void;
  destroy(): void;
}

/** 手持ちの参照とショップへの導線。 */
export interface TrayContext {
  getSave(): SaveData;
  onShop(): void;
}

const DRAG_START_PX = 8;

interface Item {
  type: PartType;
  button: HTMLButtonElement;
  count: HTMLElement;
  reason: HTMLElement;
}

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

/** 部品トレイ。その面の limits にある種類だけを並べ、残り個数を出す。 */
export function mountTray(
  el: HTMLElement,
  stage: StageDef,
  getBoard: () => BoardState,
  sink: TraySink,
  ctx: TrayContext,
): Tray {
  const items: Item[] = trayTypes(stage).map((type) => {
    const count = h('span', { class: 'tray-count' });
    const reason = h('span', { class: 'tray-reason' });
    const button = h(
      'button',
      { class: 'tray-item', type: 'button', 'data-type': type },
      symbolIcon(type),
      h('span', { class: 'tray-name' }, CATALOG[type].label),
      count,
      reason,
    );
    return { type, button, count, reason };
  });
  const row = h('div', { class: 'tray-row' }, ...items.map((i) => i.button));
  const note = h('button', { class: 'tray-note', type: 'button', hidden: '' });
  note.addEventListener('click', () => ctx.onShop());
  el.replaceChildren(row, note);

  const update = (): void => {
    const board = getBoard();
    const save = ctx.getSave();
    const armed = sink.getArmed();
    const short: PartType[] = [];
    for (const { type, button, count, reason } of items) {
      const left = availableCount(stage, board, type, save);
      // 面の上限に対して手持ちが足りず、ショップで買える種類
      if (ownedTypeCount(save, type) < (stage.limits[type] ?? 0) && isPurchasable(save, defaultItemKey(type))) short.push(type);
      const why = availabilityReason(save, stage, board, type);
      count.textContent = `残り ${left} / 上限 ${stage.limits[type] ?? 0}`;
      reason.textContent = REASON_LABEL[why];
      reason.hidden = why === 'ok';
      button.dataset.reason = why;
      button.disabled = left <= 0;
      button.classList.toggle('empty', left <= 0);
      button.setAttribute('aria-pressed', String(armed === type));
      const suffix = why === 'ok' ? '' : `(${REASON_LABEL[why]})`;
      button.setAttribute('aria-label', `${CATALOG[type].label} 残り ${left} 個、上限 ${stage.limits[type] ?? 0} 個${suffix}`);
    }
    note.hidden = short.length === 0;
    note.textContent = short.length === 0 ? '' : `${short.map((t) => CATALOG[t].label).join('・')}はショップで買えます ›`;
    if (armed && availableCount(stage, board, armed, save) <= 0) sink.setArmed(null);
  };

  // ---- ポインタ: タップで選択、動かしたらドラッグ ----
  for (const { type, button } of items) {
    let pid: number | null = null;
    let start = { x: 0, y: 0 };
    let dragging = false;

    const finish = (e: PointerEvent, phase: 'end' | 'cancel'): void => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (button.hasPointerCapture(e.pointerId)) button.releasePointerCapture(e.pointerId);
      if (dragging) {
        dragging = false;
        sink.trayDrag(type, phase, e.clientX, e.clientY);
      } else if (phase === 'end') {
        sink.setArmed(sink.getArmed() === type ? null : type);
      }
    };

    const onDown = (e: PointerEvent): void => {
      if (pid !== null || e.button !== 0 || button.disabled) return;
      pid = e.pointerId;
      start = { x: e.clientX, y: e.clientY };
      dragging = false;
      button.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent): void => {
      if (e.pointerId !== pid) return;
      if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_START_PX) {
        dragging = true;
        sink.setArmed(null);
      }
      if (dragging) sink.trayDrag(type, 'move', e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent): void => finish(e, 'end');
    const onCancel = (e: PointerEvent): void => finish(e, 'cancel');
    // キーボード操作(Enter / Space)では click だけが来る(detail が 0)
    const onClick = (e: MouseEvent): void => {
      if (e.detail === 0) sink.setArmed(sink.getArmed() === type ? null : type);
    };

    button.addEventListener('pointerdown', onDown);
    button.addEventListener('pointermove', onMove);
    button.addEventListener('pointerup', onUp);
    button.addEventListener('pointercancel', onCancel);
    button.addEventListener('click', onClick);
  }

  update();
  return {
    update,
    destroy() {
      el.replaceChildren();
    },
  };
}
