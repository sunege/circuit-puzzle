import { CATALOG } from '../../board/catalog';
import { hasItemValue, parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import { removePart, removeWire, setPartSetting, setPartValue } from '../../board/model';
import type { BoardState } from '../../board/model';
import { buy } from '../../game/progress';
import { placeCheck, rotateCheck, swapOptions } from '../placement';
import { stageMarkers } from '../../stages/types';
import type { Popover } from '../popover';
import { pushBoard, updateSave } from '../state';
import { stepSetting } from '../valueSlider';
import type { SettingSlider } from '../valueSlider';
import { openAdjustPopover } from './adjustPopover';
import type { InteractionCtx } from './context';
import { partBox } from './geometry';
import type { Rect } from './geometry';
import { removeSelection, selectionBounds } from './multiSelect';
import { openSwapPopover } from './swapPopover';
import { createPartToolbar } from './toolbar';
import { partAvoidRects, wireAnchor, worldRectToScreen } from './toolbarPlace';

export interface Selection {
  /** トレイで選んだ品物を変える(変わったときだけ描き直してトレイに知らせる)。 */
  setArmed(key: ItemKey | null): void;
  /** 品物を置いて選択する。置けなければ理由を一時的に出して false。 */
  place(key: ItemKey, x: number, y: number): boolean;
  rotateSelected(): void;
  /** render の終わりに: ツールバー・案内を今の選択に合わせる。moving は部品の移動中(ツールバーを隠す)。 */
  sync(board: BoardState, moving: boolean): void;
  /** 盤面のキー操作(Esc・Delete / Backspace・R・[ ])。 */
  onKey(e: KeyboardEvent): void;
  destroy(): void;
}

const HINT_TEXT = '盤面をタップして置く';

/** 開いているポップアップ(交換か調整。一度に 1 つ)と、その部品。 */
interface OpenPop {
  kind: 'swap' | 'adjust';
  popover: Popover;
  partId: string;
  value: number | undefined;
  setting: number | undefined;
  slider?: SettingSlider;
}

/** 選択(部品・配線)と、そばのツールバー(回転・交換・調整・削除)・交換と調整のポップアップ・案内・キー操作。 */
export function createSelection(ctx: InteractionCtx): Selection {
  const { opts } = ctx;
  const { store, stage } = opts;
  let barKey = '';
  let moving = false;
  let pop: OpenPop | null = null;
  /** 調整のスライダを動かしている間、仮の盤面(ctx.override)を出しているか。 */
  let adjustPreviewing = false;
  /** ポップアップがツールバーと同じ側(か表示領域いっぱい)に出ていて、ツールバーを隠しているか。 */
  let barCovered = false;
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
        visible: (t) => t.kind === 'part' && hasItemValue(t.part.type),
        onClick: () => togglePop('swap'),
      },
      {
        id: 'adjust',
        icon: '⚙',
        label: '調整',
        visible: (t) => t.kind === 'part' && CATALOG[t.part.type].adjustable,
        onClick: () => togglePop('adjust'),
      },
      {
        id: 'delete',
        icon: '✕',
        label: '削除',
        text: (t) => (t.kind === 'multi' ? `削除(${t.count} ${t.wiresOnly ? '本' : '個'})` : '削除'),
        visible: () => true,
        onClick: () => deleteSelected(),
      },
    ],
  );
  opts.host.append(toolbar.el);

  /** 選択中の部品(移動中は仮の盤面の位置)・配線の枠(.board-area の px)。 */
  const anchorInHost = (hostRect: DOMRect): Rect | null => {
    const svgRect = opts.svg.getBoundingClientRect();
    const origin = { x: svgRect.left - hostRect.left, y: svgRect.top - hostRect.top };
    const shown = ctx.override ?? ctx.present();
    if (ctx.multi) {
      const box = selectionBounds(shown, ctx.multi);
      return box ? worldRectToScreen(box, opts.viewport.getView(), origin) : null;
    }
    const part = ctx.selected ? shown.parts.find((p) => p.id === ctx.selected) : undefined;
    const wire = !part && ctx.selectedWire ? shown.wires.find((w) => w.id === ctx.selectedWire) : undefined;
    const world = part ? partBox(part) : wire ? wireAnchor(wire) : null;
    return world ? worldRectToScreen(world, opts.viewport.getView(), origin) : null;
  };

  const applyConceal = (): void => toolbar.conceal(moving || (pop !== null && barCovered));

  /** ツールバー(と交換のポップアップ)を選択中の部品・配線のそばへ置き直す。 */
  const layoutToolbar = (): void => {
    if (toolbar.el.hidden) return;
    const hostRect = opts.host.getBoundingClientRect();
    const anchor = anchorInHost(hostRect);
    const svgRect = opts.svg.getBoundingClientRect();
    const shown = ctx.override ?? ctx.present();
    const selPart = ctx.selected ? shown.parts.find((p) => p.id === ctx.selected) : undefined;
    // 選んだ部品の近くのタグと端子の点も避ける(T58)
    const near = selPart
      ? partAvoidRects(selPart, stageMarkers(stage), opts.viewport.getView(), { x: svgRect.left - hostRect.left, y: svgRect.top - hostRect.top })
      : [];
    const avoid = (opts.toolbarAvoid?.() ?? [])
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.left - hostRect.left, y: r.top - hostRect.top, w: r.width, h: r.height }))
      .concat(near);
    toolbar.place(anchor, { w: hostRect.width, h: hostRect.height }, avoid);
    pop?.popover.reposition();
  };

  /** 「交換」「調整」のボタン: 同じものが開いていれば閉じ、別のものが開いていれば閉じてから開く。 */
  function togglePop(kind: OpenPop['kind']): void {
    const was = pop?.kind;
    pop?.popover.close();
    if (was === kind) return;
    if (kind === 'swap') openSwap();
    else openAdjust();
  }

  const selectedPart = () => (ctx.selected ? ctx.present().parts.find((p) => p.id === ctx.selected) : undefined);

  /** ポップアップの置き方(部品のそば、ツールバーの反対側を先に試す)と閉じたときの後始末。 */
  const popPlacing = (kind: OpenPop['kind']) => ({
    host: opts.host,
    anchor: () => {
      const hostRect = opts.host.getBoundingClientRect();
      const a = anchorInHost(hostRect);
      return a ? { left: hostRect.left + a.x, top: hostRect.top + a.y, width: a.w, height: a.h } : null;
    },
    prefer: (): 'above' | 'below' => (toolbar.side() === 'below' ? 'above' : 'below'),
    onPlace: (side: string) => {
      const bar = toolbar.side();
      barCovered = bar !== null && side !== (bar === 'below' ? 'above' : 'below');
      applyConceal();
    },
    // 「交換」「調整」のボタンは自分で開閉する
    ignoreOutside: (t: Node) => toolbar.el.contains(t),
    onClose: () => {
      pop = null;
      toolbar.setExpanded(kind, false);
      applyConceal();
      if (adjustPreviewing) {
        adjustPreviewing = false;
        ctx.override = null;
        ctx.render();
      }
    },
  });

  /** 「交換」: 選んだ部品の種類の値の格子。 */
  function openSwap(): void {
    const part = selectedPart();
    if (!part) return;
    const popover = openSwapPopover({
      ...popPlacing('swap'),
      stage,
      part,
      save: () => store.getState().save,
      board: ctx.present,
      onSwap: (key, purchase) => {
        if (purchase) updateSave(store, (save) => buy(save, key));
        swapSelected(key);
      },
    });
    pop = { kind: 'swap', popover, partId: part.id, value: part.value, setting: part.setting };
    toolbar.setExpanded('swap', true);
    applyConceal();
  }

  /** 「調整」: 可変抵抗・可変コンデンサの setting のスライダ。動かしている間は仮の盤面、決まったら履歴に 1 件。 */
  function openAdjust(): void {
    const part = selectedPart();
    if (!part || !CATALOG[part.type].adjustable) return;
    const { popover, slider } = openAdjustPopover({
      ...popPlacing('adjust'),
      part,
      preview: (id, setting) => {
        adjustPreviewing = true;
        ctx.override = setPartSetting(ctx.present(), id, setting);
        ctx.render();
      },
      commit: (id, setting) => commitSetting(id, setting),
    });
    pop = { kind: 'adjust', popover, partId: part.id, value: part.value, setting: part.setting, slider };
    toolbar.setExpanded('adjust', true);
    applyConceal();
  }

  /** 調整を確定する(変わったときだけ履歴に 1 件)。 */
  function commitSetting(id: string, setting: number): void {
    const board = ctx.present();
    const next = setPartSetting(board, id, setting);
    const hadPreview = adjustPreviewing;
    adjustPreviewing = false;
    ctx.override = null;
    if (next !== board) pushBoard(store, next);
    else if (hadPreview) ctx.render();
  }
  const stopViewport = opts.viewport.onChange(layoutToolbar);

  /** 選択(部品・配線)を外す。 */
  function clearSelection(): void {
    ctx.selected = null;
    ctx.selectedWire = null;
    ctx.multi = null;
    ctx.render();
  }

  const setArmed = (key: ItemKey | null): void => {
    // トレイの品物を選んだら、部品・配線の選択は外す(選んだままトレイから次の部品を置ける)
    const unselect = key !== null && (ctx.selected !== null || ctx.selectedWire !== null || ctx.multi !== null);
    const toolOff = key !== null && ctx.tool !== null; // 「範囲」「消す」はトレイの品物を選ぶとオフ
    if (ctx.armed === key && !unselect && !toolOff) return;
    if (unselect) {
      ctx.selected = null;
      ctx.selectedWire = null;
      ctx.multi = null;
    }
    if (toolOff) {
      ctx.tool = null;
      opts.onToolChange();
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

  /** 選択中の部品の値を、手持ちの別の値の品物に差し替える(配線と位置はそのまま。履歴に 1 件。買って交換も履歴はこの 1 件)。 */
  function swapSelected(key: ItemKey): void {
    const value = parseItemKey(key)?.value;
    if (!ctx.selected || value === undefined) return;
    const board = ctx.present();
    const part = board.parts.find((p) => p.id === ctx.selected);
    if (!part || !swapOptions(store.getState().save, stage, board, part)?.some((o) => o.key === key)) return;
    pushBoard(store, setPartValue(board, part.id, value));
  }

  function deleteSelected(): void {
    if (ctx.multi) {
      const next = removeSelection(ctx.present(), ctx.multi);
      ctx.multi = null;
      if (next !== ctx.present()) pushBoard(store, next);
    } else if (ctx.selected) {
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

  const sync = (board: BoardState, isMoving: boolean): void => {
    moving = isMoving;
    const selWire = ctx.selectedWire ? board.wires.find((w) => w.id === ctx.selectedWire) : undefined;
    const base = ctx.selected ? board.parts.find((p) => p.id === ctx.selected) : undefined;
    // 選択が変わった・部品がなくなった・値が変わった(キーで元に戻すなど)らポップアップを閉じる
    if (pop && (pop.partId !== base?.id || pop.value !== base.value)) pop.popover.close();
    // 調整が変わった(確定・元に戻す・キー)ら、スライダを合わせる
    if (pop && base && pop.setting !== base.setting) {
      pop.setting = base.setting;
      pop.slider?.show(base);
    }
    const multi = ctx.multi;
    const key = multi
      ? `m|${multi.parts.join(',')}|${multi.wires.join(',')}`
      : base
        ? `p|${base.id}|${base.value ?? ''}`
        : selWire
          ? `w|${selWire.id}`
          : '';
    if (key !== barKey) {
      barKey = key;
      toolbar.show(
        multi
          ? { kind: 'multi', count: multi.parts.length + multi.wires.length, wiresOnly: multi.parts.length === 0 }
          : base
            ? { kind: 'part', part: base }
            : selWire
              ? { kind: 'wire' }
              : null,
      );
    }
    applyConceal();
    syncHint();
    layoutToolbar();
  };

  // ---- キーボード(デスクトップ) ----
  const onKey = (e: KeyboardEvent): void => {
    if (opts.isLocked?.()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') {
      setArmed(null);
      if (ctx.tool) {
        ctx.tool = null;
        opts.onToolChange();
      }
      clearSelection();
    } else if ((ctx.selected || ctx.selectedWire || ctx.multi) && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      deleteSelected();
    } else if (ctx.selected && (e.key === 'r' || e.key === 'R')) {
      rotateSelected();
    } else if (ctx.selected && ['[', ']', '{', '}'].includes(e.key)) {
      // 調整を 1 段(Shift で 10 段)動かす。US 配列の Shift+[ は {
      const part = selectedPart();
      if (part?.setting === undefined) return;
      e.preventDefault();
      const dir = e.key === '[' || e.key === '{' ? -1 : 1;
      commitSetting(part.id, stepSetting(part.setting, dir * (e.shiftKey ? 10 : 1)));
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
      pop?.popover.close();
      toolbar.destroy();
      if (hintTimer !== undefined) clearTimeout(hintTimer);
    },
  };
}
