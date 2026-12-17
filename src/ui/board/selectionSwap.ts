// 選択の「置く」と「交換」(T120 で selection.ts から分けた): トレイの品物を置いて選ぶ・置いた直後の値(種類)の選択・
// 「⇄ 交換」のポップアップと、値・種類の差し替え。
import { CATALOG, PART_FAMILY_LABELS, familyOf } from '../../board/catalog';
import { hasItemValue, parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import { setPartType, setPartValue } from '../../board/model';
import type { PlacedPart } from '../../board/model';
import { toggleFavorite } from '../../game/progress';
import { kitTypeValues } from '../../stages/kit';
import { isInventoryFree } from '../../stages/types';
import { setLastUsed } from '../lastUsed';
import { placeTurned } from '../autoTurn';
import { WIRE_INSERTED, swapOptions } from '../placement';
import { pushBoard, updateSave } from '../state';
import { allSwapCount, canSwapFamily, swapChoice } from '../swapModel';
import { stepValueKey } from '../valueStep';
import type { InteractionCtx } from './context';
import type { OpenPop } from './selectionPop';
import { openSwapPopover } from './swapPopover';
import type { SwapPopoverOptions } from './swapPopover';

/** 交換のポップアップの置き方(selection の popPlacing('swap'))。 */
export type SwapPlacing = Pick<SwapPopoverOptions, 'host' | 'anchor' | 'prefer' | 'over' | 'onPlace' | 'ignoreOutside' | 'onClose'>;

export interface SelectionSwapDeps {
  ctx: InteractionCtx;
  selectedPart(): PlacedPart | undefined;
  /** 置けなかった理由を一時的に出す。 */
  flash(message: string, ms?: number): void;
  placing(): SwapPlacing;
  /** 開いているポップアップ(交換・調整・タイミング)を閉じる。 */
  closePop(): void;
  /** 交換のポップアップを開いた(selection が覚えて、ツールバーの「交換」を開いた状態にする)。 */
  opened(pop: OpenPop): void;
}

export interface SelectionSwap {
  /** 品物を置いて選択する。置けなければ理由を一時的に出して false。 */
  place(key: ItemKey, x: number, y: number): boolean;
  /** 「交換」: 選んだ部品の値の格子(まとまりの部品は種類のチップ)。title は置いた直後の「値を選ぶ」「種類を選ぶ」のとき。 */
  openSwap(title?: string): void;
  /** 「◀ ▶」: 選んだ部品の値を隣の値へ(T253)。動かせなければ何もしない。 */
  step(dir: 1 | -1): void;
  /** その向きに動かせない理由(動かせるなら null)。 */
  stepReason(part: PlacedPart, dir: 1 | -1): string | null;
}

export function createSelectionSwap(d: SelectionSwapDeps): SelectionSwap {
  const { ctx } = d;
  const { store, stage } = ctx.opts;
  const save = () => store.getState().save;

  function openSwap(title?: string): void {
    const part = d.selectedPart();
    if (!part) return;
    const popover = openSwapPopover({
      ...d.placing(),
      ...(title === undefined ? {} : { title }),
      stage,
      part,
      save,
      board: ctx.present,
      toggleFavorite: (key) => updateSave(store, (s) => toggleFavorite(s, key, stage.lab === true)),
      onSwap: (key) => {
        swapSelected(key);
        setLastUsed(key);
      },
    });
    d.opened({ kind: 'swap', popover, partId: part.id, type: part.type, value: part.value, setting: part.setting });
  }

  const place = (key: ItemKey, x: number, y: number): boolean => {
    const r = placeTurned(ctx.present(), stage, key, x, y, save());
    if (!r.ok) {
      d.flash(r.reason);
      return false;
    }
    const next = r.board;
    const inserted = next.wires !== ctx.present().wires; // 配線の上に置いて、配線を切って間に入れた(T277)
    ctx.selected = next.parts[next.parts.length - 1].id;
    ctx.selectedWire = null;
    ctx.armed = null;
    pushBoard(store, next);
    ctx.render();
    ctx.opts.onArmedChange();
    setLastUsed(key);
    if (inserted) d.flash(WIRE_INSERTED);
    offerChoice();
    return true;
  };

  /**
   * 置いた直後、「すべて」に並ぶ値が 2 つ以上あれば値の選択(交換ポップアップ)を開く(T82・T252)。実験室は常に開く(T89)。
   * まとまりの部品(T120)は、その面で使える仲間が 2 種類以上なら種類の選択を開く(実験室も同じ条件)。
   */
  function offerChoice(): void {
    const part = d.selectedPart();
    if (!part) return;
    const family = familyOf(part.type);
    if (family !== null) {
      if (!canSwapFamily(save(), stage, part)) return;
      d.closePop();
      openSwap(`${PART_FAMILY_LABELS[family]}の種類を選ぶ`);
      return;
    }
    if (!hasItemValue(part.type)) return;
    if (stage.kit) {
      if (kitTypeValues(stage.kit, part.type).length < 2) return; // 部品セットの values が 2 つ以上あれば開く(T258・T264)
    } else if (!isInventoryFree(stage) && allSwapCount(save(), stage, ctx.present(), part) < 2) return;
    d.closePop();
    openSwap(`${CATALOG[part.type].label}の値を選ぶ`);
  }

  /**
   * 選択中の部品を、別の値の品物(まとまりの部品は同じまとまりの別の種類。T120)に差し替える。
   * 配線と位置はそのまま。履歴に 1 件(履歴は 1 件)。
   */
  function swapSelected(key: ItemKey): void {
    const item = parseItemKey(key);
    if (!ctx.selected || !item) return;
    const board = ctx.present();
    const part = board.parts.find((p) => p.id === ctx.selected);
    if (!part) return;
    if (item.type !== part.type) {
      const kind = swapChoice(save(), stage, board, part, key).kind;
      if (kind === 'swap') pushBoard(store, setPartType(board, part.id, item.type));
      return;
    }
    if (item.value === undefined) return;
    if (stage.kit) {
      if (swapChoice(save(), stage, board, part, key).kind !== 'swap') return; // 部品セットの values にない値には替えられない(T258・T264)
    } else if (!(isInventoryFree(stage) || swapOptions(save(), stage, part)?.includes(key))) return;
    pushBoard(store, setPartValue(board, part.id, item.value));
  }

  const stepReason = (part: PlacedPart, dir: 1 | -1): string | null =>
    stepValueKey(save(), stage, ctx.present(), part, dir) === null ? `これより${dir === 1 ? '大きい' : '小さい'}値はありません` : null;

  function step(dir: 1 | -1): void {
    const part = d.selectedPart();
    if (!part) return;
    const key = stepValueKey(save(), stage, ctx.present(), part, dir);
    if (key === null) return;
    swapSelected(key);
    setLastUsed(key);
  }

  return { place, openSwap, step, stepReason };
}
