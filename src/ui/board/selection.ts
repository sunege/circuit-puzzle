import { CATALOG } from '../../board/catalog';
import { parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import { removePart, removeWire, setPartValue } from '../../board/model';
import type { BoardState } from '../../board/model';
import { placeCheck, rotateCheck, swapOptions } from '../placement';
import { pushBoard } from '../state';
import { createValueSlider } from '../valueSlider';
import type { InteractionCtx } from './context';
import { createOpBar } from './opbar';

export interface Selection {
  /** トレイで選んだ品物を変える(変わったときだけ描き直してトレイに知らせる)。 */
  setArmed(key: ItemKey | null): void;
  /** 品物を置いて選択する。置けなければ理由を一時的に出して false。 */
  place(key: ItemKey, x: number, y: number): boolean;
  rotateSelected(): void;
  /** render の終わりに: 操作パネル・編集中の合図・案内を今の選択に合わせる。 */
  sync(board: BoardState, shown: BoardState): void;
  /** 盤面のキー操作(Esc・Delete / Backspace・R)。 */
  onKey(e: KeyboardEvent): void;
  destroy(): void;
}

const HINT_TEXT = '盤面をタップして置く';

/** 選択(部品・配線)と操作パネル(交換・値のスライダ)・案内・キー操作。 */
export function createSelection(ctx: InteractionCtx): Selection {
  const { opts } = ctx;
  const { store, stage } = opts;
  let barKey = '';
  let editing = false;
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
    hintTimer = setTimeout(() => {
      hintTimer = undefined;
      syncHint();
    }, 1600);
  };

  // 値のスライダ(`adjustable` の部品 = 可変抵抗・可変コンデンサ用。今ある部品には出ない)。動かしている間は仮の盤面(override)で盤面とグラフだけ更新し、確定時に履歴へ 1 件積む
  const slider = createValueSlider(stage, {
    preview: (id, value) => {
      ctx.override = setPartValue(ctx.present(), id, value);
      ctx.render();
    },
    commit: (id, value) => {
      ctx.override = null;
      pushBoard(store, setPartValue(ctx.present(), id, value));
      ctx.render();
    },
  });
  const bar = createOpBar(
    {
      onRotate: () => rotateSelected(),
      onDelete: () => deleteSelected(),
      onClose: () => clearSelection(),
      onSwap: (key) => swapSelected(key),
    },
    slider.el,
  );
  opts.panelHost.append(bar.el);

  /** 選択(部品・配線)を外す。トレイに戻る。 */
  function clearSelection(): void {
    ctx.selected = null;
    ctx.selectedWire = null;
    ctx.render();
  }

  const setArmed = (key: ItemKey | null): void => {
    if (ctx.armed === key) return;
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
      bar.notice(r.reason);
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

  const sync = (board: BoardState, shown: BoardState): void => {
    const selWire = ctx.selectedWire ? shown.wires.find((w) => w.id === ctx.selectedWire) : undefined;
    const base = ctx.selected ? board.parts.find((p) => p.id === ctx.selected) : undefined;
    const swaps = base ? swapOptions(store.getState().save, stage, board, base) : null;
    const swapKey = swaps ? swaps.map((o) => `${o.key}*${o.left}`).join(',') : '';
    const key = base ? `p|${base.id}|${base.value ?? ''}|${swapKey}` : selWire ? `w|${selWire.id}` : '';
    if (key !== barKey) {
      barKey = key;
      bar.show(base ? { kind: 'part', part: base, swaps } : selWire ? { kind: 'wire' } : null);
      slider.show(base && CATALOG[base.type].adjustable ? base : null);
    }
    const nowEditing = key !== '';
    if (nowEditing !== editing) {
      editing = nowEditing;
      opts.onEditingChange(editing);
    }
    syncHint();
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
      bar.destroy();
      slider.destroy();
      if (hintTimer !== undefined) clearTimeout(hintTimer);
      bar.el.remove();
    },
  };
}
