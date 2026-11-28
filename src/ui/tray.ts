import { defaultItemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType } from '../board/model';
import { isPurchasable } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { h } from './dom';
import { lastUsedKey } from './lastUsed';
import { availableCount, trayTypes } from './placement';
import { createTrayButton } from './trayButton';
import type { TrayButton } from './trayButton';
import { openTrayBuy } from './trayBuy';
import type { TrayBuy } from './trayBuy';
import { defaultPlaceKey, tabCountText, trayTypeReason } from './trayModel';
import { createScroller, wheelToHorizontal } from './trayScroll';

export { symbolIcon } from './traySymbol';
export { REASON_LABEL } from './trayButton';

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
  /** 「買う」のポップアップを重ねる要素(play の画面)。 */
  popoverHost: HTMLElement;
  /** 部品カードを開く(T62)。長押し・右クリック・「? 説明」から。 */
  openCard(type: PartType): void;
}

const HELP_MESSAGE = '説明する種類を選んでください';

/**
 * 部品トレイ(T82)。その面で置ける種類のボタンだけを並べる(右肩に「盤上の数/上限」・置けない理由)。
 * 押すと既定の値(最後に使った値か手持ちの最小)を選んで盤をタップで置く。値は置いた直後に選ぶ。
 * 手持ちがなければ「買う」。最後の「? 説明」(か長押し・右クリック)で部品カード。
 */
export function mountTray(
  el: HTMLElement,
  stage: StageDef,
  getBoard: () => BoardState,
  sink: TraySink,
  ctx: TrayContext,
): Tray {
  let types = trayTypes(stage, ctx.getSave());
  let buttons: TrayButton[] = [];
  let buyPop: TrayBuy | null = null;
  let buyType: PartType | null = null;
  let helpPending = false;

  const keyFor = (type: PartType): ItemKey | null =>
    defaultPlaceKey(ctx.getSave(), stage, getBoard(), type, lastUsedKey(type));

  const setHelp = (on: boolean): void => {
    helpPending = on;
    helpButton.classList.toggle('open', on);
    helpButton.setAttribute('aria-pressed', String(on));
    helpMsg.hidden = !on;
  };

  const closeBuy = (): void => buyPop?.close();

  const openBuy = (button: TrayButton): void => {
    buyType = button.type;
    buyPop = openTrayBuy({
      host: ctx.popoverHost,
      anchor: () => (button.el.isConnected ? button.el.getBoundingClientRect() : null),
      stage,
      type: button.type,
      save: ctx.getSave,
      board: getBoard,
      trade: ctx.trade,
      ignoreOutside: (t) => el.contains(t),
      onClose: () => {
        buyPop = null;
        buyType = null;
        update();
      },
    });
    update();
  };

  const tap = (button: TrayButton): void => {
    const type = button.type;
    if (helpPending) {
      setHelp(false);
      ctx.openCard(type);
      return;
    }
    const save = ctx.getSave();
    const key = keyFor(type);
    if (key !== null) {
      closeBuy();
      const armed = sink.getArmed();
      sink.setArmed(armed !== null && parseItemKey(armed)?.type === type ? null : key);
      return;
    }
    const why = trayTypeReason(save, stage, getBoard(), type);
    if (why === 'inventory' && isPurchasable(save, defaultItemKey(type))) {
      if (buyType === type) closeBuy();
      else {
        closeBuy();
        openBuy(button);
      }
      return;
    }
    closeBuy();
    button.shake();
  };

  const makeButton = (type: PartType): TrayButton => {
    const button: TrayButton = createTrayButton(type, {
      key: () => (helpPending ? null : keyFor(type)),
      onTap: () => tap(button),
      onCard: () => {
        setHelp(false);
        ctx.openCard(type);
      },
      onDragStart: () => {
        closeBuy();
        sink.setArmed(null);
      },
      onDrag: (key, phase, x, y) => sink.trayDrag(key, phase, x, y),
    });
    return button;
  };

  const helpButton = h('button', { class: 'tray-help', type: 'button', 'aria-label': '部品の説明', 'aria-pressed': 'false' }, '? 説明');
  helpButton.addEventListener('click', () => setHelp(!helpPending));
  const helpMsg = h('div', { class: 'tray-help-msg', role: 'status', hidden: '' }, HELP_MESSAGE);
  const typesEl = h('div', { class: 'tray-types', role: 'group', 'aria-label': '部品の種類' });
  // 故障の面(T104)は部品を置かない(盤を編集できない)
  const emptyEl = stage.fault
    ? h('span', { class: 'tray-empty tray-fault', hidden: '' }, 'この面は部品を置きません。テスターで調べて、壊れた部品を新品に交換します')
    : h('span', { class: 'tray-empty', hidden: '' }, 'この面は配線だけで解きます');
  const scroller = createScroller(typesEl, 'types-scroller');
  wheelToHorizontal(typesEl);
  el.replaceChildren(scroller.el, emptyEl, helpMsg);

  function update(): void {
    const board = getBoard();
    const save = ctx.getSave();
    const armed = sink.getArmed();
    // 手持ちが変わって種類が増減したら、ボタンを作り直す
    const nextTypes = stage.fault ? [] : trayTypes(stage, save);
    if (buttons.length === 0 || nextTypes.join() !== types.join()) {
      types = nextTypes;
      const old = new Map(buttons.map((b) => [b.type, b]));
      buttons = types.map((type) => old.get(type) ?? makeButton(type));
      typesEl.replaceChildren(...buttons.map((b) => b.el), helpButton);
      if (buyType !== null && !types.includes(buyType)) closeBuy();
    }
    const armedType = armed === null ? null : parseItemKey(armed)?.type;
    for (const b of buttons) {
      b.update(tabCountText(stage, board, b.type), trayTypeReason(save, stage, board, b.type), b.type === armedType);
    }
    emptyEl.hidden = types.length > 0;
    helpButton.hidden = types.length === 0;
    if (types.length === 0) setHelp(false);
    // まだ買えない種類になったら「買う」は閉じる
    if (buyType !== null && !isPurchasable(save, defaultItemKey(buyType))) closeBuy();
    buyPop?.update();
    scroller.refresh();
    if (armed && availableCount(stage, board, armed, save) <= 0) sink.setArmed(null);
  }

  update();
  return {
    update,
    destroy() {
      buyPop?.close();
      scroller.destroy();
      el.replaceChildren();
    },
  };
}
