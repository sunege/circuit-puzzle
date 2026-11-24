import { EMPTY_BOARD, removePart } from '../../board/model';
import type { BoardState, PartType, PlacedPart, Rot } from '../../board/model';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { hitPart, snapPlacement, tryMove, tryPlace, tryRotate } from '../placement';
import { pushBoard } from '../state';
import type { AppStore } from '../state';
import type { TraySink } from '../tray';
import { CELL } from './geometry';
import { createOpBar } from './opbar';
import { symbolShapes } from './symbols';
import { s } from './svg';
import type { Viewport } from './viewport';

export interface InteractionOptions {
  svg: SVGSVGElement;
  /** 盤面を載せている要素(.board-area)。操作バーと、2 本指の検出に使う。 */
  host: HTMLElement;
  store: AppStore;
  stage: StageDef;
  viewport: Viewport;
  /** 盤面(履歴の現在値、または移動中の仮の盤面)を svg に描く。 */
  draw(board: BoardState): void;
  /** 「トレイで選んだ部品」が変わったとき(トレイの見た目を直すために)呼ばれる。 */
  onArmedChange(): void;
}

export interface BoardInteraction extends TraySink {
  /** 盤面と重ね描き(選択・置く位置の影)を描き直す。履歴が変わったときに呼ぶ。 */
  render(): void;
  destroy(): void;
}

interface Ghost {
  type: PartType;
  x: number;
  y: number;
  rot: Rot;
  valid: boolean;
}

type Gesture =
  | { kind: 'press'; pointerId: number; startClient: { x: number; y: number }; partId: string | null }
  | {
      kind: 'drag';
      pointerId: number;
      part: PlacedPart;
      startWorld: { x: number; y: number };
      base: BoardState;
    };

/** 指を動かしたとみなす距離(画面 px)。これ未満ならタップ。 */
const DRAG_START_PX = 6;

const partTransform = (x: number, y: number, rot: number): string => `translate(${x * CELL} ${y * CELL}) rotate(${rot})`;

function selectionShape(part: PlacedPart): SVGElement {
  const tall = part.type === 'spdt';
  return s(
    'g',
    { class: 'selection', transform: partTransform(part.x, part.y, part.rot) },
    s('rect', { x: -12, y: tall ? -52 : -26, width: 104, height: tall ? 104 : 52, rx: 8 }),
  );
}

function ghostShape(g: Ghost): SVGElement {
  return s(
    'g',
    { class: g.valid ? 'part ghost' : 'part ghost invalid', transform: partTransform(g.x, g.y, g.rot) },
    ...symbolShapes(g.type),
  );
}

/**
 * 盤面のポインタ操作(部品の配置・選択・移動・回転・削除)。
 * - 1 本指/マウス: 部品の本体をタップで選択、ドラッグで移動(格子点にスナップ)。
 * - トレイからのドラッグ、またはトレイをタップして盤面をタップで置く。
 * - 2 本目の指が触れたら 1 本指の操作を取り消す(ピンチ・スクロールは viewport が扱う)。
 * 編集は 1 操作ごとに履歴へ 1 回積む。createViewport より後に作ること(登録順に依存する)。
 */
export function createBoardInteraction(opts: InteractionOptions): BoardInteraction {
  const { svg, host, store, stage, viewport } = opts;
  const present = (): BoardState => store.getState().play?.history.present ?? EMPTY_BOARD;

  let selected: string | null = null;
  let armed: PartType | null = null;
  let gesture: Gesture | null = null;
  let override: BoardState | null = null; // 移動中の仮の盤面(履歴には積まない)
  let ghost: Ghost | null = null;
  let barKey = '';

  const hint = h('div', { class: 'board-hint', hidden: '' }, '盤面をタップして置く');
  const bar = createOpBar({ onRotate: () => rotateSelected(), onDelete: () => deleteSelected() });
  host.append(hint, bar.el);

  // ---- 描画 ----
  const render = (): void => {
    const board = present();
    if (selected && !board.parts.some((p) => p.id === selected && !p.fixed)) selected = null;
    const shown = override ?? board;
    opts.draw(shown);
    const sel = selected ? shown.parts.find((p) => p.id === selected) : undefined;
    if (sel) svg.append(selectionShape(sel));
    if (ghost) svg.append(ghostShape(ghost));
    const base = selected ? board.parts.find((p) => p.id === selected) : undefined;
    const key = base ? `${base.id}|${base.value ?? ''}` : '';
    if (key !== barKey) {
      barKey = key;
      bar.show(base ?? null);
    }
    hint.hidden = armed === null;
  };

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

  // ---- 編集(1 操作 = 履歴 1 件) ----
  const setArmed = (type: PartType | null): void => {
    if (armed === type) return;
    armed = type;
    render();
    opts.onArmedChange();
  };

  const place = (type: PartType, x: number, y: number): boolean => {
    const next = tryPlace(present(), stage, type, x, y);
    if (!next) return false;
    selected = next.parts[next.parts.length - 1].id;
    armed = null;
    pushBoard(store, next);
    render();
    opts.onArmedChange();
    return true;
  };

  function rotateSelected(): void {
    if (!selected) return;
    const next = tryRotate(present(), stage, selected);
    if (!next) {
      bar.notice('回せません(盤面の外)');
      return;
    }
    pushBoard(store, next);
  }

  function deleteSelected(): void {
    if (!selected) return;
    const next = removePart(present(), selected);
    selected = null;
    pushBoard(store, next);
    render();
  }

  // ---- 2 本指の検出: 2 本目が触れたら 1 本指の操作を取り消す ----
  const touches = new Set<number>();
  const abort = (): void => {
    if (!gesture && !override && !ghost) return;
    gesture = null;
    override = null;
    ghost = null;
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
    if (e.button !== 0 || gesture || touches.size > 1) return;
    const w = toWorld(e.clientX, e.clientY);
    const partId = hitPart(present(), w.x, w.y, viewport.getView().scale);
    gesture = { kind: 'press', pointerId: e.pointerId, startClient: { x: e.clientX, y: e.clientY }, partId };
    svg.setPointerCapture(e.pointerId);
  };

  const onMove = (e: PointerEvent): void => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    if (gesture.kind === 'press') {
      const moved = Math.hypot(e.clientX - gesture.startClient.x, e.clientY - gesture.startClient.y);
      if (moved <= DRAG_START_PX) return;
      const board = present();
      const { partId } = gesture;
      const part = !armed && partId ? board.parts.find((p) => p.id === partId) : undefined;
      if (!part) {
        gesture = null; // 何もない所のドラッグは何もしない
        return;
      }
      selected = part.id;
      gesture = {
        kind: 'drag',
        pointerId: e.pointerId,
        part,
        startWorld: toWorld(gesture.startClient.x, gesture.startClient.y),
        base: board,
      };
    }
    if (gesture.kind !== 'drag') return;
    const w = toWorld(e.clientX, e.clientY);
    const x = gesture.part.x + Math.round((w.x - gesture.startWorld.x) / CELL);
    const y = gesture.part.y + Math.round((w.y - gesture.startWorld.y) / CELL);
    const next = tryMove(gesture.base, stage, gesture.part.id, x, y);
    if (next) {
      override = next;
      ghost = null;
    } else {
      override = null; // 外に出る位置では元のまま。置けない位置に赤い影を出す
      ghost = { type: gesture.part.type, x, y, rot: gesture.part.rot, valid: false };
    }
    render();
  };

  const onUp = (e: PointerEvent): void => {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    gesture = null;
    if (g.kind === 'drag') {
      const next = override;
      override = null;
      ghost = null;
      if (next && next !== g.base) pushBoard(store, next);
    } else if (armed) {
      const w = toWorld(e.clientX, e.clientY);
      const at = snapPlacement(w.x, w.y);
      place(armed, at.x, at.y);
    } else {
      selected = g.partId;
    }
    render();
  };

  const onCancel = (e: PointerEvent): void => {
    if (gesture && e.pointerId === gesture.pointerId) abort();
  };

  // ---- キーボード(デスクトップ) ----
  const onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') {
      selected = null;
      setArmed(null);
      render();
    } else if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      deleteSelected();
    } else if (selected && (e.key === 'r' || e.key === 'R')) {
      rotateSelected();
    }
  };

  host.addEventListener('pointerdown', onHostDown, true);
  window.addEventListener('pointerup', onWindowEnd, true);
  window.addEventListener('pointercancel', onWindowEnd, true);
  window.addEventListener('keydown', onKey);
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onCancel);

  render();

  return {
    render,
    getArmed: () => armed,
    setArmed,
    trayDrag(type, phase, clientX, clientY) {
      if (phase === 'cancel' || touches.size > 1) {
        ghost = null;
        render();
        return;
      }
      const inside = insideSvg(clientX, clientY);
      const w = toWorld(clientX, clientY);
      const at = snapPlacement(w.x, w.y);
      if (phase === 'move') {
        ghost = inside
          ? { type, x: at.x, y: at.y, rot: 0, valid: tryPlace(present(), stage, type, at.x, at.y) !== null }
          : null;
      } else {
        ghost = null;
        if (inside) place(type, at.x, at.y);
      }
      render();
    },
    destroy() {
      host.removeEventListener('pointerdown', onHostDown, true);
      window.removeEventListener('pointerup', onWindowEnd, true);
      window.removeEventListener('pointercancel', onWindowEnd, true);
      window.removeEventListener('keydown', onKey);
      bar.destroy();
      hint.remove();
      bar.el.remove();
    },
  };
}
