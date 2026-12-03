import { defaultItemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType } from '../board/model';
import { isPurchasable } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { h } from './dom';
import { lastFamilyType, lastUsedKey } from './lastUsed';
import { availableCount, trayTypes } from './placement';
import { createTrayButton } from './trayButton';
import type { TrayButton } from './trayButton';
import { openTrayBuy } from './trayBuy';
import type { TrayBuy } from './trayBuy';
import { defaultFamilyMember, defaultPlaceKey, groupCountText, groupReason, trayGroups } from './trayModel';
import type { TrayGroup } from './trayModel';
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
 * まとまりの仲間(T120。トランジスタなど)は 1 つのボタンにまとめ、最後に使った仲間(なければ最初に置ける仲間)を置く。
 * 手持ちがなければ「買う」。最後の「? 説明」(か長押し・右クリック)で部品カード。
 */
export function mountTray(
  el: HTMLElement,
  stage: StageDef,
  getBoard: () => BoardState,
  sink: TraySink,
  ctx: TrayContext,
): Tray {
  let groups: TrayGroup[] = [];
  let buttons: TrayButton[] = [];
  let buyPop: TrayBuy | null = null;
  let buyType: PartType | null = null;
  let helpPending = false;

  const keyFor = (type: PartType): ItemKey | null =>
    defaultPlaceKey(ctx.getSave(), stage, getBoard(), type, lastUsedKey(type));
  /** そのボタンで今「置く」種類(まとまりは置ける仲間。どれも置けなければ null)。 */
  const placeType = (g: TrayGroup): PartType | null =>
    g.family === null ? g.members[0] : defaultFamilyMember(ctx.getSave(), stage, getBoard(), g.family, lastFamilyType(g.family));
  /** 記号・説明カードに出す種類(置けなければ最初の仲間)。 */
  const shownType = (g: TrayGroup): PartType => placeType(g) ?? g.members[0];
  const groupKey = (g: TrayGroup): ItemKey | null => {
    const t = placeType(g);
    return t === null ? null : keyFor(t);
  };

  const setHelp = (on: boolean): void => {
    helpPending = on;
    helpButton.classList.toggle('open', on);
    helpButton.setAttribute('aria-pressed', String(on));
    helpMsg.hidden = !on;
  };

  const closeBuy = (): void => buyPop?.close();

  const openBuy = (button: TrayButton, type: PartType): void => {
    buyType = type;
    buyPop = openTrayBuy({
      host: ctx.popoverHost,
      anchor: () => (button.el.isConnected ? button.el.getBoundingClientRect() : null),
      stage,
      type,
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

  const armedIn = (g: TrayGroup, armed: ItemKey | null): boolean => {
    const t = armed === null ? undefined : parseItemKey(armed)?.type;
    return t !== undefined && g.members.includes(t);
  };

  const tap = (button: TrayButton): void => {
    const g = button.group;
    if (helpPending) {
      setHelp(false);
      ctx.openCard(shownType(g));
      return;
    }
    const save = ctx.getSave();
    const key = groupKey(g);
    if (key !== null) {
      closeBuy();
      sink.setArmed(armedIn(g, sink.getArmed()) ? null : key);
      return;
    }
    // どの仲間も置けない: 最初の仲間で「買う」か、上限なら揺らす
    const type = g.members[0];
    const why = groupReason(save, stage, getBoard(), g.members);
    if (why === 'inventory' && isPurchasable(save, defaultItemKey(type))) {
      if (buyType === type) closeBuy();
      else {
        closeBuy();
        openBuy(button, type);
      }
      return;
    }
    closeBuy();
    button.shake();
  };

  const makeButton = (g: TrayGroup): TrayButton => {
    const button: TrayButton = createTrayButton(g, {
      key: () => (helpPending ? null : groupKey(g)),
      onTap: () => tap(button),
      onCard: () => {
        setHelp(false);
        ctx.openCard(shownType(g));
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
    const sig = (gs: TrayGroup[]): string => gs.map((g) => `${g.id}:${g.members.join('+')}`).join();
    const nextGroups = trayGroups(nextTypes, stage.lesson === true);
    if (buttons.length === 0 || sig(nextGroups) !== sig(groups)) {
      groups = nextGroups;
      const old = new Map(buttons.map((b) => [`${b.group.id}:${b.group.members.join('+')}`, b]));
      buttons = groups.map((g) => old.get(`${g.id}:${g.members.join('+')}`) ?? makeButton(g));
      typesEl.replaceChildren(...buttons.map((b) => b.el), helpButton);
      if (buyType !== null && !nextTypes.includes(buyType)) closeBuy();
    }
    for (const b of buttons) {
      const g = b.group;
      b.update(groupCountText(stage, board, g.members), groupReason(save, stage, board, g.members), armedIn(g, armed), shownType(g));
    }
    emptyEl.hidden = groups.length > 0;
    helpButton.hidden = groups.length === 0;
    if (groups.length === 0) setHelp(false);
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
