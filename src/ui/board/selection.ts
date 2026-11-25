import { parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import { removePart, removeWire, setPartValue } from '../../board/model';
import type { BoardState } from '../../board/model';
import { placeCheck, rotateCheck, swapOptions } from '../placement';
import { pushBoard } from '../state';
import type { InteractionCtx } from './context';
import { partBox } from './geometry';
import { createPartToolbar, NO_SWAP_TEXT } from './toolbar';
import { wireAnchor, worldRectToScreen } from './toolbarPlace';

export interface Selection {
  /** トレイで選んだ品物を変える(変わったときだけ描き直してトレイに知らせる)。 */
  setArmed(key: ItemKey | null): void;
  /** 品物を置いて選択する。置けなければ理由を一時的に出して false。 */
  place(key: ItemKey, x: number, y: number): boolean;
  rotateSelected(): void;
  /** render の終わりに: ツールバー・案内を今の選択に合わせる。moving は部品の移動中(ツールバーを隠す)。 */
  sync(board: BoardState, moving: boolean): void;
  /** 盤面のキー操作(Esc・Delete / Backspace・R)。 */
  onKey(e: KeyboardEvent): void;
  destroy(): void;
}

const HINT_TEXT = '盤面をタップして置く';

/** 選択(部品・配線)と、そばのツールバー(回転・交換・削除)・案内・キー操作。 */
export function createSelection(ctx: InteractionCtx): Selection {
  const { opts } = ctx;
  const { store, stage } = opts;
  let barKey = '';
  let hintTimer: ReturnType<typeof setTimeout> | undefined;

  /** トレイで選択中ならその案内、置けなかった理由の表示中ならそれを、盤の上端のバナーへ出す。 */
  const syncHint = (): void => {
    if (hintTimer !== undefined) return;
    opts.onHint(ctx.armed === null ? null : HINT_TEXT, false);
  };
  /** 置けなかった理由を一時的に出す。 */
  const flashHint = (message: string): void => {
    if (hintTimer !== undefined) clearTimeout(hintTimer);
    opts.onHint(message, true);
    layoutToolbar(); // 上端のバナーに重ねない
    hintTimer = setTimeout(() => {
      hintTimer = undefined;
      syncHint();
      layoutToolbar();
    }, 1600);
  };

  const toolbar = createPartToolbar(
    [
      { id: 'rotate', icon: '↻', label: '回転', visible: (t) => t.kind === 'part', onClick: () => rotateSelected() },
      {
        id: 'swap',
        icon: '⇄',
        label: '交換',
        visible: (t) => t.kind === 'part' && t.swaps !== null,
        disabledReason: (t) => (t.kind === 'part' && t.swaps?.length === 0 ? NO_SWAP_TEXT : null),
        onClick: () => toolbar.toggleSwaps(),
      },
      { id: 'delete', icon: '✕', label: '削除', visible: () => true, onClick: () => deleteSelected() },
    ],
    (key) => swapSelected(key),
  );
  opts.host.append(toolbar.el);

  /** ツールバーを選択中の部品(移動中は仮の盤面の位置)・配線のそばへ置き直す。 */
  const layoutToolbar = (): void => {
    if (toolbar.el.hidden) return;
    const hostRect = opts.host.getBoundingClientRect();
    const svgRect = opts.svg.getBoundingClientRect();
    const origin = { x: svgRect.left - hostRect.left, y: svgRect.top - hostRect.top };
    const shown = ctx.override ?? ctx.present();
    const part = ctx.selected ? shown.parts.find((p) => p.id === ctx.selected) : undefined;
    const wire = !part && ctx.selectedWire ? shown.wires.find((w) => w.id === ctx.selectedWire) : undefined;
    const world = part ? partBox(part) : wire ? wireAnchor(wire) : null;
    const anchor = world ? worldRectToScreen(world, opts.viewport.getView(), origin) : null;
    const avoid = (opts.toolbarAvoid?.() ?? [])
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.left - hostRect.left, y: r.top - hostRect.top, w: r.width, h: r.height }));
    toolbar.place(anchor, { w: hostRect.width, h: hostRect.height }, avoid);
  };
  const stopViewport = opts.viewport.onChange(layoutToolbar);

  /** 選択(部品・配線)を外す。 */
  function clearSelection(): void {
    ctx.selected = null;
    ctx.selectedWire = null;
    ctx.render();
  }

  const setArmed = (key: ItemKey | null): void => {
    // トレイの品物を選んだら、部品・配線の選択は外す(選んだままトレイから次の部品を置ける)
    const unselect = key !== null && (ctx.selected !== null || ctx.selectedWire !== null);
    if (ctx.armed === key && !unselect) return;
    if (unselect) {
      ctx.selected = null;
      ctx.selectedWire = null;
    }
    ctx.armed = key;
    ctx.render();
    opts.onArmedChange();
  };

  const place = (key: ItemKey, x: number, y: number): boolean => {
    const r = placeCheck(ctx.present(), stage, key, x, y, store.getState().save);
    if (!r.ok) {
      flashHint(r.reason);
      return false;
    }
    const next = r.board;
    ctx.selected = next.parts[next.parts.length - 1].id;
    ctx.selectedWire = null;
    ctx.armed = null;
    pushBoard(store, next);
    ctx.render();
    opts.onArmedChange();
    return true;
  };

  function rotateSelected(): void {
    if (!ctx.selected) return;
    const r = rotateCheck(ctx.present(), stage, ctx.selected);
    if (!r.ok) {
      flashHint(r.reason);
      return;
    }
    pushBoard(store, r.board);
  }

  /** 選択中の部品の値を、手持ちの別の値の品物に差し替える(配線と位置はそのまま。履歴に 1 件)。 */
  function swapSelected(key: ItemKey): void {
    const value = parseItemKey(key)?.value;
    if (!ctx.selected || value === undefined) return;
    const board = ctx.present();
    const part = board.parts.find((p) => p.id === ctx.selected);
    if (!part || !swapOptions(store.getState().save, stage, board, part)?.some((o) => o.key === key)) return;
    pushBoard(store, setPartValue(board, part.id, value));
  }

  function deleteSelected(): void {
    if (ctx.selected) {
      const next = removePart(ctx.present(), ctx.selected);
      ctx.selected = null;
      pushBoard(store, next);
    } else if (ctx.selectedWire) {
      const next = removeWire(ctx.present(), ctx.selectedWire);
      ctx.selectedWire = null;
      pushBoard(store, next);
    } else {
      return;
    }
    ctx.render();
  }

  const sync = (board: BoardState, moving: boolean): void => {
    const selWire = ctx.selectedWire ? board.wires.find((w) => w.id === ctx.selectedWire) : undefined;
    const base = ctx.selected ? board.parts.find((p) => p.id === ctx.selected) : undefined;
    const swaps = base ? swapOptions(store.getState().save, stage, board, base) : null;
    const swapKey = swaps ? swaps.map((o) => `${o.key}*${o.left}`).join(',') : '';
    const key = base ? `p|${base.id}|${base.value ?? ''}|${swapKey}` : selWire ? `w|${selWire.id}` : '';
    if (key !== barKey) {
      barKey = key;
      toolbar.show(base ? { kind: 'part', part: base, swaps } : selWire ? { kind: 'wire' } : null);
    }
    toolbar.conceal(moving);
    syncHint();
    layoutToolbar();
  };

  // ---- キーボード(デスクトップ) ----
  const onKey = (e: KeyboardEvent): void => {
    if (opts.isLocked?.()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') {
      setArmed(null);
      clearSelection();
    } else if ((ctx.selected || ctx.selectedWire) && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      deleteSelected();
    } else if (ctx.selected && (e.key === 'r' || e.key === 'R')) {
      rotateSelected();
    }
  };

  return {
    setArmed,
    place,
    rotateSelected,
    sync,
    onKey,
    destroy() {
      stopViewport();
      toolbar.destroy();
      if (hintTimer !== undefined) clearTimeout(hintTimer);
    },
  };
}
