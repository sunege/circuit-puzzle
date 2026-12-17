import type { BoardState } from '../../board/model';
import { MARKER_LAST } from '../../board/markers';
import { stageMarkers } from '../../stages/types';
import { markerAddCheck, markerRemoveCheck } from '../placement';
import { pushBoard } from '../state';
import type { InteractionCtx } from './context';
import { CELL } from './geometry';
import { markerTagRect } from './labels';
import { createPartToolbar } from './toolbar';
import { worldRectToScreen } from './toolbarPlace';

// 実験室の測定点の足す・選ぶ・消す(T90)。ふつうの面では何もしない。

export interface ProbeEdit {
  /** 「＋ 測定点」の入り切り(入れると部品・配線の選択・トレイの選択・道具は外れる)。 */
  setArmed(on: boolean): void;
  /** 今、測定点をもう 1 つ足せるか(消えている測定点があるか)。 */
  canAdd(board: BoardState): boolean;
  /** 盤のタップ(ワールド座標): 「置く」状態ならその点に足す。置けなければ理由を flash。足せたら true。 */
  place(world: { x: number; y: number }): boolean;
  /** 測定点を選ぶ(ツールバーに「削除」だけ出す)。 */
  select(label: string): void;
  /** 選んだ測定点・置く状態を外す(ほかの選択・道具・テスターに切り替わったとき)。 */
  clear(): void;
  /** render の先頭: ほかの選択・道具があれば外し、なくなった測定点の選択も外す。 */
  prune(board: BoardState): void;
  /** render の終わり: ツールバーを合わせ、ボタンの見た目が変わるなら onToolChange を呼ぶ。 */
  sync(board: BoardState): void;
  destroy(): void;
}

export function createProbeEdit(ctx: InteractionCtx, flash: (message: string) => void): ProbeEdit {
  const { opts } = ctx;
  const { stage, host, svg, store, viewport } = opts;
  const lab = stage.lab === true;
  let lastBtn: string | null = null; // 最初の描画ではボタンはまだない(onToolChange を呼ばない)
  let barKey = '';

  const count = (board: BoardState): number => stageMarkers(stage, board).filter((m) => !m.rail).length;
  const canAdd = (board: BoardState): boolean => lab && count(board) < stage.markers.length;

  const remove = (): void => {
    const label = ctx.selectedMarker;
    if (!label) return;
    const r = markerRemoveCheck(ctx.present(), stage, label);
    if (!r.ok) {
      flash(r.reason);
      return;
    }
    ctx.selectedMarker = null;
    pushBoard(store, r.board);
    ctx.render();
  };
  const toolbar = createPartToolbar([
    {
      id: 'delete',
      row: 'part',
      icon: '✕',
      label: '削除',
      visible: (t) => t.kind === 'marker',
      disabledReason: (t) => (t.kind === 'marker' && t.last ? MARKER_LAST : null),
      onClick: remove,
    },
  ]);
  if (lab) host.append(toolbar.el);

  const layout = (): void => {
    if (toolbar.el.hidden || !ctx.selectedMarker) return;
    const board = ctx.override ?? ctx.present();
    const markers = stageMarkers(stage, board);
    const m = markers.find((q) => q.label === ctx.selectedMarker && !q.rail);
    if (!m) return;
    const hostRect = host.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    const t = markerTagRect(m, markers);
    const at = { x: Math.min(t.x0, m.x * CELL), y: Math.min(t.y0, m.y * CELL) };
    const world = { ...at, w: Math.max(t.x1, m.x * CELL) - at.x, h: Math.max(t.y1, m.y * CELL) - at.y };
    const anchor = worldRectToScreen(world, viewport.getView(), { x: svgRect.left - hostRect.left, y: svgRect.top - hostRect.top });
    const avoid = (opts.toolbarAvoid?.() ?? [])
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.left - hostRect.left, y: r.top - hostRect.top, w: r.width, h: r.height }));
    toolbar.place(anchor, { w: hostRect.width, h: hostRect.height }, avoid);
  };
  const stopViewport = viewport.onChange(layout);

  const onKey = (e: KeyboardEvent): void => {
    if (!lab || opts.isLocked?.()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') {
      if (ctx.selectedMarker || ctx.probeArmed) api.clear();
    } else if (ctx.selectedMarker && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      remove();
    }
  };
  window.addEventListener('keydown', onKey);

  const api: ProbeEdit = {
    canAdd,
    setArmed(on) {
      if (!lab || ctx.probeArmed === on || (on && !canAdd(ctx.present()))) return;
      ctx.probeArmed = on;
      if (on) {
        ctx.selected = ctx.selectedWire = ctx.selectedMarker = null;
        ctx.multi = null;
        if (ctx.armed || ctx.tool) {
          ctx.armed = null;
          ctx.tool = null;
          opts.onArmedChange();
        }
      }
      ctx.render();
    },
    place(world) {
      const board = ctx.present();
      const r = markerAddCheck(board, stage, { x: Math.round(world.x / CELL), y: Math.round(world.y / CELL) });
      if (!r.ok) {
        flash(r.reason);
        return false;
      }
      ctx.probeArmed = false;
      pushBoard(store, r.board);
      ctx.render();
      return true;
    },
    select(label) {
      if (!lab) return;
      ctx.selected = ctx.selectedWire = null;
      ctx.multi = null;
      ctx.selectedMarker = label;
    },
    clear() {
      if (!ctx.selectedMarker && !ctx.probeArmed) return;
      ctx.selectedMarker = null;
      ctx.probeArmed = false;
      ctx.render();
    },
    prune(board) {
      if (!lab) return;
      const busy = ctx.selected !== null || ctx.selectedWire !== null || ctx.multi !== null || ctx.armed !== null || ctx.tool !== null;
      if (busy) ctx.selectedMarker = null;
      if (ctx.selectedMarker && !stageMarkers(stage, board).some((m) => m.label === ctx.selectedMarker && !m.rail)) ctx.selectedMarker = null;
      if (ctx.probeArmed && (busy || !canAdd(board))) ctx.probeArmed = false;
    },
    sync(board) {
      if (!lab) return;
      const key = ctx.selectedMarker ? `${ctx.selectedMarker}|${count(board) <= 1}` : '';
      if (key !== barKey) {
        barKey = key;
        toolbar.show(ctx.selectedMarker ? { kind: 'marker', label: ctx.selectedMarker, last: count(board) <= 1 } : null);
      }
      layout();
      const btn = `${ctx.probeArmed}|${canAdd(board)}`;
      const first = lastBtn === null;
      if (btn !== lastBtn) {
        lastBtn = btn;
        if (!first) opts.onToolChange();
      }
    },
    destroy() {
      stopViewport();
      window.removeEventListener('keydown', onKey);
      toolbar.destroy();
    },
  };
  return api;
}
