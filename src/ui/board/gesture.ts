import type { BoardState, GridPoint, PlacedPart } from '../../board/model';
import { movableFixedPartIds, movableMarkerLabels } from '../../stages/fixtures';
import { stageMarkers } from '../../stages/types';
import { isDoubleTap, pickTarget } from '../hit';
import { moveTurned } from '../autoTurn';
import { snapPlacement } from '../placement';
import { pushBoard } from '../state';
import type { TraySink } from '../tray';
import { connectedWires, leadAxis, tryWirePath } from '../wiring';
import type { WireAxis } from '../wiring';
import type { InteractionCtx } from './context';
import { tapFixedPart } from './fixedTap';
import { pickableFixedIds } from './repair';
import { createAutoPan } from './autoPan';
import { CELL } from './geometry';
import { createHover } from './hover';
import { hitMarkerTag } from './markerHit';
import { endMarkerDrag, startMarkerDrag, updateMarkerDrag } from './markerDrag';
import type { MarkerDrag } from './markerDrag';
import { isEmptySelection, rectFromPoints, removeWires, selectInRect, wiresAlong } from './multiSelect';
import { wirePlan } from './overlay';
import type { Selection } from './selection';
import type { TesterMode } from './testerMode';
import type { ProbeEdit } from './probeEdit';
import { createTrayDrag } from './trayDrag';
import { BOX_HIDDEN } from './blackBoxMark';

type Gesture =
  | {
      kind: 'press';
      pointerId: number;
      startClient: { x: number; y: number };
      partId: string | null;
      wireId: string | null;
      /** 押した位置の接続点(部品本体より優先。ここからドラッグすると配線が始まる)。 */
      point: GridPoint | null;
      /** テスター中に押した位置のピンを立てられる点。 */
      pin: GridPoint | null;
      /** 何もない所からのドラッグが範囲選択になる(「範囲」がオン、または Shift)。 */
      select: boolean;
      /** 押した位置の、動かせる OUT のタグのラベル(ここからドラッグすると OUT を動かす。T88)。 */
      tag: string | null;
    }
  | ({ kind: 'marker'; pointerId: number } & MarkerDrag)
  | { kind: 'select'; pointerId: number; start: { x: number; y: number } }
  | { kind: 'erase'; pointerId: number; ids: Set<string>; last: { x: number; y: number } }
  | {
      kind: 'wire';
      pointerId: number;
      from: GridPoint;
      /** 押した位置(ワールド座標)。曲がり角の向きを決める基準。 */
      start: { x: number; y: number };
      world: { x: number; y: number };
      /** 最初に 0.5 マス動いた向き。まだ動いていなければ null(プレビューは横が先)。 */
      axis: WireAxis | null;
    }
  | { kind: 'pan'; pointerId: number; last: { x: number; y: number } }
  | { kind: 'drag'; pointerId: number; part: PlacedPart; startWorld: { x: number; y: number }; base: BoardState; turned?: boolean };

/** 配線中の操作。 */
export type WireGesture = Extract<Gesture, { kind: 'wire' }>;

/** 指を動かしたとみなす距離(画面 px)。これ未満ならタップ。 */
const DRAG_START_PX = 6;

export interface Gestures {
  /** 配線中ならその操作(プレビューを描くため)。 */
  wiring(): WireGesture | null;
  trayDrag: TraySink['trayDrag'];
  /** 部品の移動中・パン中(選んだ部品のツールバーを隠す)。 */
  moving(): boolean;
  /** マウスのホバーの印を付け直す(描き直しのあとに呼ぶ)。 */
  drawHover(): void;
  destroy(): void;
}

/**
 * 盤面のポインタ操作: 押下・移動・離す、パン・自動パン、2 本目の指の検出、トレイからのドラッグ。
 * 作ったときにイベントを登録する(createViewport より後であること)。
 */
export function createGestures(ctx: InteractionCtx, selection: Selection, tester: TesterMode, probes: ProbeEdit): Gestures {
  const { svg, host, store, stage, viewport } = ctx.opts;
  const render = (): void => ctx.render();
  const movable = movableFixedPartIds(stage);
  const locked = stage.fault !== undefined; // 故障の面は盤を編集できない(線・移動・範囲・消しゴムなし。T104)
  const placing = (): boolean => ctx.armed !== null || ctx.probeArmed; // 品物か測定点を「置く」状態(T90)

  let gesture: Gesture | null = null;
  let lastTap: { id: string; time: number } | null = null; // ダブルタップ(回転)の検出用
  const hover = createHover(ctx);
  // 指が端に近い間の自動パン(部品・OUT の移動中・配線中だけ)
  const autoPan = createAutoPan(svg, viewport, () => gesture?.kind === 'drag' || gesture?.kind === 'wire' || gesture?.kind === 'marker', (x, y) => updateDrag(x, y));

  // ---- 座標 ----
  const toWorld = (clientX: number, clientY: number): { x: number; y: number } => {
    const r = svg.getBoundingClientRect();
    const v = viewport.getView();
    return { x: v.x + (clientX - r.left) / v.scale, y: v.y + (clientY - r.top) / v.scale };
  };
  const insideSvg = (clientX: number, clientY: number): boolean => {
    const r = svg.getBoundingClientRect();
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  };

  // ---- 2 本指の検出: 2 本目が触れたら 1 本指の操作を取り消す ----
  const touches = new Set<number>();
  const abort = (): void => {
    if (!gesture && !ctx.override && !ctx.ghost) return;
    gesture = null;
    ctx.rect = null;
    ctx.erasing = null;
    autoPan.stop();
    endPan();
    ctx.override = null;
    ctx.ghost = null;
    ctx.markerGhost = null;
    render();
  };
  const onHostDown = (e: PointerEvent): void => {
    touches.add(e.pointerId);
    if (touches.size >= 2) abort();
  };
  const onWindowEnd = (e: PointerEvent): void => {
    touches.delete(e.pointerId);
  };

  // ---- 盤面上のポインタ ----
  const onDown = (e: PointerEvent): void => {
    hover.clear();
    if (e.button !== 0 || gesture || touches.size > 1) return;
    const w = toWorld(e.clientX, e.clientY);
    const board = ctx.present();
    const scale = viewport.getView().scale;
    const testerOn = tester.isOn();
    if (ctx.tool === 'erase' && !locked) {
      // 消しゴム: なぞった配線を薄くして、離すとまとめて消す(押しただけならその 1 本)
      const ids = new Set<string>(wiresAlong(board, w, w, scale));
      gesture = { kind: 'erase', pointerId: e.pointerId, ids, last: w };
      ctx.erasing = ids;
      svg.setPointerCapture(e.pointerId);
      render();
      return;
    }
    const markers = stageMarkers(stage, board);
    // 動かせる OUT のタグはほかより先に見る(点は配線、タグは移動。T88)
    const tag = testerOn || placing() ? null : hitMarkerTag(markers, movableMarkerLabels(stage), w.x, w.y, scale);
    const hit = tag ? { kind: 'none' as const } : pickTarget(board, markers, w.x, w.y, scale, { selectedId: ctx.selected, armed: placing(), movable: pickableFixedIds(stage) });
    // 接続点、または既存の配線の途中の格子点(分岐)からのドラッグで配線が始まる
    // テスター中は配線も部品の移動も始めない(ドラッグはパン)。格子点はピンを立てる対象で、
    // 部品の本体を押したときはその部品の近いほうの端子に立てる(選択はしない)
    const point = testerOn || locked ? null : hit.kind === 'point' ? hit.point : hit.kind === 'wire' ? hit.branch : null;
    const pin =
      !testerOn || placing()
        ? null
        : hit.kind === 'part'
          ? tester.pinOnPart(board, hit.id, w.x, w.y)
          : tester.pinAt(board, w.x, w.y, scale);
    const partId = hit.kind === 'part' && !locked ? hit.id : null;
    const wireId = hit.kind === 'wire' ? hit.id : null;
    gesture = {
      kind: 'press',
      pointerId: e.pointerId,
      startClient: { x: e.clientX, y: e.clientY },
      partId,
      wireId,
      point,
      pin,
      select: !tag && !locked && hit.kind === 'none' && !testerOn && !placing() && (ctx.tool === 'select' || (e.shiftKey && e.pointerType === 'mouse')),
      tag,
    };
    svg.setPointerCapture(e.pointerId);
  };

  /** 部品の移動中・配線中に、指の位置(client 座標)に合わせて仮の盤面や線を更新する。 */
  const updateDrag = (clientX: number, clientY: number): void => {
    if (gesture?.kind === 'wire') {
      gesture.world = toWorld(clientX, clientY);
      gesture.axis ??= leadAxis(gesture.start.x, gesture.start.y, gesture.world.x, gesture.world.y);
      render();
      return;
    }
    if (gesture?.kind === 'marker') {
      updateMarkerDrag(ctx, gesture, toWorld(clientX, clientY));
      render();
      return;
    }
    if (gesture?.kind !== 'drag') return;
    const w = toWorld(clientX, clientY);
    const x = gesture.part.x + Math.round((w.x - gesture.startWorld.x) / CELL);
    const y = gesture.part.y + Math.round((w.y - gesture.startWorld.y) / CELL);
    const r = moveTurned(gesture.base, stage, gesture.part.id, x, y, movable);
    gesture.turned = r.ok && r.turned === true;
    if (r.ok) {
      ctx.override = r.board;
      ctx.ghost = null;
    } else {
      ctx.override = null; // 外に出る・重なる位置では元のまま。置けない位置に赤い影を出す
      ctx.ghost = { type: gesture.part.type, x, y, rot: gesture.part.rot, valid: false };
    }
    render();
  };

  const endPan = (): void => svg.classList.remove('panning');

  const onMove = (e: PointerEvent): void => {
    if (!gesture && e.pointerType === 'mouse' && e.buttons === 0) hover.move(toWorld(e.clientX, e.clientY), tester.isOn());
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    autoPan.track(e.clientX, e.clientY);
    if (gesture.kind === 'erase') {
      const to = toWorld(e.clientX, e.clientY);
      for (const id of wiresAlong(ctx.present(), gesture.last, to, viewport.getView().scale)) gesture.ids.add(id);
      gesture.last = to;
      render();
      return;
    }
    if (gesture.kind === 'select') {
      ctx.rect = rectFromPoints(gesture.start, toWorld(e.clientX, e.clientY));
      render();
      return;
    }
    if (gesture.kind === 'press') {
      const moved = Math.hypot(e.clientX - gesture.startClient.x, e.clientY - gesture.startClient.y);
      if (moved <= DRAG_START_PX) return;
      const board = ctx.present();
      const { partId, point, tag } = gesture;
      const md = tag ? startMarkerDrag(ctx, tag, toWorld(gesture.startClient.x, gesture.startClient.y)) : null;
      if (md) {
        // タグのドラッグ = OUT の移動
        ctx.selected = ctx.selectedWire = null;
        ctx.multi = null;
        gesture = { kind: 'marker', pointerId: e.pointerId, ...md };
        autoPan.start();
        updateDrag(e.clientX, e.clientY);
        return;
      }
      if (point) {
        // 接続点からのドラッグ = 配線の開始
        ctx.selected = null;
        ctx.selectedWire = null;
        gesture = {
          kind: 'wire',
          pointerId: e.pointerId,
          from: point,
          start: toWorld(gesture.startClient.x, gesture.startClient.y),
          world: toWorld(e.clientX, e.clientY),
          axis: null,
        };
        render();
        autoPan.start();
        return;
      }
      const part = !placing() && !tester.isOn() && partId ? board.parts.find((p) => p.id === partId) : undefined;
      if (!part && gesture.select) {
        gesture = { kind: 'select', pointerId: e.pointerId, start: toWorld(gesture.startClient.x, gesture.startClient.y) };
        ctx.selected = null;
        ctx.selectedWire = null;
        ctx.multi = null;
        ctx.rect = rectFromPoints(gesture.start, toWorld(e.clientX, e.clientY));
        render();
        return;
      }
      if (!part) {
        // 何もない所(部品・接続点の外。選択中のトレイの部品があっても同じ)のドラッグ = パン
        gesture = { kind: 'pan', pointerId: e.pointerId, last: gesture.startClient };
        svg.classList.add('panning');
      } else {
        ctx.selected = part.id;
        ctx.selectedWire = null;
        ctx.multi = null;
        gesture = {
          kind: 'drag',
          pointerId: e.pointerId,
          part,
          startWorld: toWorld(gesture.startClient.x, gesture.startClient.y),
          base: board,
        };
        autoPan.start();
      }
    }
    if (gesture.kind === 'pan') {
      viewport.panBy(e.clientX - gesture.last.x, e.clientY - gesture.last.y);
      gesture.last = { x: e.clientX, y: e.clientY };
      return;
    }
    updateDrag(e.clientX, e.clientY);
  };

  const onUp = (e: PointerEvent): void => {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    gesture = null;
    autoPan.stop();
    endPan();
    if (g.kind === 'pan') return;
    if (g.kind === 'erase') {
      const board = ctx.present();
      ctx.erasing = null;
      const next = removeWires(board, g.ids);
      if (next !== board) pushBoard(store, next);
    } else if (g.kind === 'select') {
      const rect = rectFromPoints(g.start, toWorld(e.clientX, e.clientY));
      ctx.rect = null;
      const sel = selectInRect(ctx.present(), rect);
      ctx.multi = isEmptySelection(sel) ? null : sel;
      if (ctx.tool === 'select') {
        ctx.tool = null; // 範囲選択は 1 回きり
        ctx.opts.onToolChange();
      }
    } else if (g.kind === 'wire') {
      const board = ctx.present();
      g.world = toWorld(e.clientX, e.clientY);
      g.axis ??= leadAxis(g.start.x, g.start.y, g.world.x, g.world.y);
      const { end } = wirePlan(g, board, stage);
      // L 字の 2 本も 1 回の操作(履歴 1 件)。部品の本体を通る線・盤の外・重複だけなら何もしない
      const next = end ? tryWirePath(board, stage, g.from, end, g.axis ?? 'h') : null;
      if (next) pushBoard(store, next);
    } else if (g.kind === 'marker') {
      endMarkerDrag(ctx, g, selection.flash);
    } else if (g.kind === 'drag') {
      const next = ctx.override;
      ctx.override = null;
      ctx.ghost = null;
      if (next && next !== g.base) pushBoard(store, next);
      if (next && g.turned) selection.flash('向きを変えて置きました', 2000);
    } else if (g.pin) {
      tester.toggle(g.pin);
    } else if (tester.isOn() && !placing()) {
      // テスター中は選択しない(操作パネルはテスターをオフにすると使える)。ブラックボックスの中は読めない(T106)
      if (tester.hiddenAt(toWorld(e.clientX, e.clientY))) selection.flash(BOX_HIDDEN);
    } else if (ctx.probeArmed) {
      probes.place(toWorld(e.clientX, e.clientY)); // 実験室の測定点を足す(T90)
    } else if (ctx.armed) {
      const w = toWorld(e.clientX, e.clientY);
      const at = snapPlacement(w.x, w.y);
      selection.place(ctx.armed, at.x, at.y);
    } else if (g.tag && stage.lab) {
      probes.select(g.tag); // 実験室の測定点のタグのタップ(T90)
    } else if (!g.partId && !g.wireId && !g.point && tapFixedPart(ctx, toWorld(e.clientX, e.clientY), viewport.getView().scale)) {
      // 固定部品のタップは部品カードを開く(T62)。選択はしない
    } else {
      ctx.selected = g.partId;
      ctx.selectedWire = g.wireId;
      ctx.selectedMarker = null;
      ctx.multi = null;
      if (g.wireId && isDoubleTap(lastTap, g.wireId, e.timeStamp)) {
        // 配線のダブルタップ: つながった配線をまとめて選ぶ
        lastTap = null;
        const ids = connectedWires(ctx.present(), stageMarkers(stage, ctx.present()), g.wireId);
        ctx.selectedWire = null;
        ctx.multi = ids.length > 0 ? { parts: [], wires: ids } : null;
      } else if (g.wireId) {
        lastTap = { id: g.wireId, time: e.timeStamp };
      } else if (g.partId) {
        // 部品の本体のダブルタップ(300 ms 以内)で回す
        if (isDoubleTap(lastTap, g.partId, e.timeStamp)) {
          lastTap = null;
          selection.rotateSelected();
        } else {
          lastTap = { id: g.partId, time: e.timeStamp };
        }
      } else {
        lastTap = null;
      }
    }
    render();
  };

  const onCancel = (e: PointerEvent): void => {
    if (gesture && e.pointerId === gesture.pointerId) abort();
  };

  host.addEventListener('pointerdown', onHostDown, true);
  window.addEventListener('pointerup', onWindowEnd, true);
  window.addEventListener('pointercancel', onWindowEnd, true);
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onCancel);
  svg.addEventListener('pointerleave', hover.clear);

  return {
    wiring: () => (gesture?.kind === 'wire' ? gesture : null),
    moving: () => gesture !== null && gesture.kind !== 'press' && gesture.kind !== 'wire',
    drawHover: hover.draw,
    trayDrag: createTrayDrag(ctx, selection, { toWorld, insideSvg, fingers: () => touches.size }),
    destroy() {
      autoPan.stop();
      host.removeEventListener('pointerdown', onHostDown, true);
      window.removeEventListener('pointerup', onWindowEnd, true);
      window.removeEventListener('pointercancel', onWindowEnd, true);
    },
  };
}
