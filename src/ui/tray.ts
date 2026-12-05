import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType } from '../board/model';
import type { SaveData } from '../game/progress';
import { isInventoryFree } from '../stages/types';
import type { StageDef } from '../stages/types';
import { h } from './dom';
import { lastFamilyType, lastUsedKey } from './lastUsed';
import { availableCount, trayTypes } from './placement';
import { createTrayButton } from './trayButton';
import type { TrayButton } from './trayButton';
import { openTrayStock } from './trayStock';
import type { TrayStock } from './trayStock';
import { defaultFamilyMember, defaultPlaceKey, groupCountText, groupReason, trayGroups, trayTypeReason } from './trayModel';
import type { TrayGroup } from './trayModel';
import { repairsLeft } from '../stages/fault';
import { valuesFixedByStage } from './trayItems';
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

/** 手持ちの参照と、「＋ 在庫」からの手持ちの出し入れ。 */
export interface TrayContext {
  getSave(): SaveData;
  /** 在庫の品物を手持ちに出す・しまうを切り替える。 */
  toggleHand(key: ItemKey): void;
  /** 「＋ 在庫」のポップアップを重ねる要素(play の画面)。 */
  popoverHost: HTMLElement;
  /** 部品カードを開く(T62)。長押し・右クリック・「? 説明」から。 */
  openCard(type: PartType): void;
}

const HELP_MESSAGE = '説明する種類を選んでください';
const STOCK_MESSAGE = '在庫を開く種類を選んでください';

/**
 * 部品トレイ(T82)。その面で置ける種類のボタンだけを並べる(右肩に「盤上の数/上限」・置けない理由)。
 * 押すと既定の値(最後に使った値か手持ちの最小)を選んで盤をタップで置く。値は置いた直後に選ぶ。
 * まとまりの仲間(T120。トランジスタなど)は 1 つのボタンにまとめ、最後に使った仲間(なければ最初に置ける仲間)を置く。
 * 手持ちに出ていなければ「＋ 在庫」の格子を開く。最後の「＋ 在庫」(押してから種類を選ぶ)で手持ちの出し入れ、「? 説明」(か長押し・右クリック)で部品カード。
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
  let stockPop: TrayStock | null = null;
  let stockType: PartType | null = null;
  let helpPending = false;
  let stockPending = false;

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

  /** 「? 説明」「＋ 在庫」は種類を選ぶ待ちの状態。どちらかが待ちの間は案内の文を出す。 */
  const showPending = (): void => {
    helpButton.classList.toggle('open', helpPending);
    helpButton.setAttribute('aria-pressed', String(helpPending));
    stockButton.classList.toggle('open', stockPending);
    stockButton.setAttribute('aria-pressed', String(stockPending));
    helpMsg.hidden = !helpPending && !stockPending;
    helpMsg.textContent = stockPending ? STOCK_MESSAGE : HELP_MESSAGE;
  };
  const setHelp = (on: boolean): void => {
    helpPending = on;
    if (on) stockPending = false;
    showPending();
  };
  const setStock = (on: boolean): void => {
    stockPending = on;
    if (on) helpPending = false;
    showPending();
  };

  const closeStock = (): void => stockPop?.close();

  const openStock = (button: TrayButton, type: PartType): void => {
    closeStock();
    stockType = type;
    stockPop = openTrayStock({
      host: ctx.popoverHost,
      anchor: () => (button.el.isConnected ? button.el.getBoundingClientRect() : null),
      stage,
      type,
      save: ctx.getSave,
      toggle: ctx.toggleHand,
      ignoreOutside: (t) => el.contains(t),
      onClose: () => {
        stockPop = null;
        stockType = null;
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
    if (stockPending) {
      setStock(false);
      openStock(button, shownType(g));
      return;
    }
    const save = ctx.getSave();
    const key = groupKey(g);
    if (key !== null) {
      closeStock();
      sink.setArmed(armedIn(g, sink.getArmed()) ? null : key);
      return;
    }
    // どの仲間も置けない: 手持ちに出ていない種類は「＋ 在庫」の格子を開き、在庫にない・上限なら揺らす
    const type = g.members.find((t) => trayTypeReason(save, stage, getBoard(), t) === 'hand');
    if (type !== undefined) {
      if (stockType === type) closeStock();
      else openStock(button, type);
      return;
    }
    closeStock();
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
        closeStock();
        sink.setArmed(null);
      },
      onDrag: (key, phase, x, y) => sink.trayDrag(key, phase, x, y),
    });
    return button;
  };

  const helpButton = h('button', { class: 'tray-help', type: 'button', 'aria-label': '部品の説明', 'aria-pressed': 'false' }, '? 説明');
  helpButton.addEventListener('click', () => setHelp(!helpPending));
  const stockButton = h('button', { class: 'tray-stock', type: 'button', 'aria-label': '在庫から手持ちに出す', 'aria-pressed': 'false' }, '＋ 在庫');
  stockButton.addEventListener('click', () => setStock(!stockPending));
  const helpMsg = h('div', { class: 'tray-help-msg', role: 'status', hidden: '' }, HELP_MESSAGE);
  const typesEl = h('div', { class: 'tray-types', role: 'group', 'aria-label': '部品の種類' });
  // 故障の面(T104)は部品を置かない(盤を編集できない)
  const emptyEl = stage.fault
    ? h('span', { class: 'tray-empty tray-fault', hidden: '' }, '')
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
      typesEl.replaceChildren(...buttons.map((b) => b.el), stockButton, helpButton);
      if (stockType !== null && !nextTypes.includes(stockType)) closeStock();
    }
    for (const b of buttons) {
      const g = b.group;
      b.update(groupCountText(stage, board, g.members), groupReason(save, stage, board, g.members), armedIn(g, armed), shownType(g));
    }
    emptyEl.hidden = groups.length > 0;
    if (stage.fault) {
      const left = repairsLeft(stage, board);
      emptyEl.textContent = `この面は部品を置きません。テスターで調べて、壊れた部品を新品に交換します${left > 0 ? `(あと ${left} 回)` : '(交換できる回数を使い切りました)'}`;
    }
    helpButton.hidden = groups.length === 0;
    // 使える値が決まっている種類だけの面は、手持ちを使わないので「＋ 在庫」を出さない
    stockButton.hidden = isInventoryFree(stage) || nextTypes.every((t) => valuesFixedByStage(stage, t));
    if (groups.length === 0) {
      setHelp(false);
      setStock(false);
    }
    stockPop?.update();
    scroller.refresh();
    if (armed && availableCount(stage, board, armed, save) <= 0) sink.setArmed(null);
  }

  update();
  return {
    update,
    destroy() {
      stockPop?.close();
      scroller.destroy();
      el.replaceChildren();
    },
  };
}
