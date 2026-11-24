import { EMPTY_BOARD, removePart, removeWire, setPartValue } from '../../board/model';
import type { BoardState, GridPoint, PartType, PlacedPart, Rot } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { createValueSlider } from '../valueSlider';
import { isDoubleTap, pickTarget } from '../hit';
import { moveCheck, placeCheck, rotateCheck, snapPlacement } from '../placement';
import { connectionPoints, hitConnection, leadAxis, planBlocked, planWire, tryWirePath, wireTarget } from '../wiring';
import type { WireAxis } from '../wiring';
import { pushBoard } from '../state';
import { formatDifference, formatReading, pointKey, testerPoints, testerReading, togglePin } from '../tester';
import type { AppStore } from '../state';
import type { TraySink } from '../tray';
import { CELL } from './geometry';
import { CALLOUT_H, calloutWidth, placeCallout } from './labels';
import type { Rect } from './labels';
import { autoPanDelta } from './viewState';
import { createOpBar } from './opbar';
import { symbolShapes } from './symbols';
import { s } from './svg';
import type { Viewport } from './viewport';

export interface InteractionOptions {
  svg: SVGSVGElement;
  /** 盤面を載せている要素(.board-area)。2 本指の検出に使う。盤の上には何も重ねない。 */
  host: HTMLElement;
  /** 操作パネルを入れる要素(.tray)。パネルは常に入れておき、表示の切り替えは `onEditingChange` で行う。 */
  panelHost: HTMLElement;
  store: AppStore;
  stage: StageDef;
  viewport: Viewport;
  /** 盤面(履歴の現在値、または移動中の仮の盤面)を svg に描く。 */
  draw(board: BoardState): void;
  /** 「トレイで選んだ部品」が変わったとき(トレイの見た目を直すために)呼ばれる。 */
  onArmedChange(): void;
  /** 部品か配線を選んでいる間 true(トレイを操作パネルに入れ替える合図)。変わったときだけ呼ばれる。 */
  onEditingChange(editing: boolean): void;
  /** 盤面の操作の案内(「盤面をタップして置く」・置けなかった理由)。null で消す。目標文の行に出す。 */
  onHint(message: string | null, warn: boolean): void;
  /** true の間は盤面のキー操作(Delete・R)を受け付けない(測定の演出中)。 */
  isLocked?(): boolean;
  /** テスター用: 盤面(固定部品込み)の評価。同じ盤面の参照なら再計算しない実装を渡す。 */
  evaluate(board: BoardState): Evaluation;
  /** テスターのピンが 2 本のときの「2 点の差」の文字(それ以外は null)。変わったときだけ呼ばれる。 */
  onTesterDiff(text: string | null): void;
}

export interface BoardInteraction extends TraySink {
  /** 盤面と重ね描き(選択・置く位置の影)を描き直す。履歴が変わったときに呼ぶ。 */
  render(): void;
  /** テスターの入り切り。切るとピンは消える。 */
  setTester(on: boolean): void;
  isTester(): boolean;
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
    }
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
  | {
      kind: 'drag';
      pointerId: number;
      part: PlacedPart;
      startWorld: { x: number; y: number };
      base: BoardState;
    };

const wireLine = (a: GridPoint, b: { x: number; y: number }, cls: string): SVGElement =>
  s('line', { x1: a.x * CELL, y1: a.y * CELL, x2: b.x, y2: b.y, class: cls });
const gridLine = (a: GridPoint, b: GridPoint, cls: string): SVGElement => wireLine(a, { x: b.x * CELL, y: b.y * CELL }, cls);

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
 *   何もない所からのドラッグは盤面のパン(トレイで選択中も同じ。6 px 未満はタップ)。
 *   部品・配線のドラッグ中は、指が表示領域の端から 32 px 以内に入ると、その向きへ自動でパンする。
 * - トレイからのドラッグ、またはトレイをタップして盤面をタップで置く。
 * - 2 本目の指が触れたら 1 本指の操作を取り消す(ピンチ・スクロールは viewport が扱う)。
 * 編集は 1 操作ごとに履歴へ 1 回積む。createViewport より後に作ること(登録順に依存する)。
 */
export function createBoardInteraction(opts: InteractionOptions): BoardInteraction {
  const { svg, host, store, stage, viewport } = opts;
  const present = (): BoardState => store.getState().play?.history.present ?? EMPTY_BOARD;

  let selected: string | null = null;
  let selectedWire: string | null = null;
  let armed: PartType | null = null;
  let gesture: Gesture | null = null;
  let override: BoardState | null = null; // 移動中の仮の盤面(履歴には積まない)
  let ghost: Ghost | null = null;
  let barKey = '';
  let lastClient = { x: 0, y: 0 }; // ドラッグ中の指の最新位置(自動パン用)
  let autoPanFrame = 0;
  let testerOn = false;
  let pins: GridPoint[] = []; // テスターのピン(古い順)
  let lastDiff: string | null = null;

  const HINT_TEXT = '盤面をタップして置く';
  let hintTimer: ReturnType<typeof setTimeout> | undefined;
  let editing = false;
  /** トレイで選択中ならその案内、置けなかった理由の表示中ならそれを、目標文の行へ出す。 */
  const syncHint = (): void => {
    if (hintTimer !== undefined) return;
    opts.onHint(armed === null ? null : HINT_TEXT, false);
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
  let lastTap: { id: string; time: number } | null = null; // ダブルタップ(回転)の検出用
  // 値のスライダ。動かしている間は仮の盤面(override)で盤面とグラフだけ更新し、確定時に履歴へ 1 件積む
  const slider = createValueSlider(stage, {
    preview: (id, value) => {
      override = setPartValue(present(), id, value);
      render();
    },
    commit: (id, value) => {
      override = null;
      pushBoard(store, setPartValue(present(), id, value));
      render();
    },
  });
  const bar = createOpBar(
    { onRotate: () => rotateSelected(), onDelete: () => deleteSelected(), onClose: () => clearSelection() },
    slider.el,
  );
  opts.panelHost.append(bar.el);

  // ---- 描画 ----
  const render = (): void => {
    const board = present();
    if (selected && !board.parts.some((p) => p.id === selected && !p.fixed)) selected = null;
    if (selectedWire && !board.wires.some((w) => w.id === selectedWire)) selectedWire = null;
    const shown = override ?? board;
    opts.draw(shown);
    const sel = selected ? shown.parts.find((p) => p.id === selected) : undefined;
    if (sel) svg.append(selectionShape(sel));
    const selWire = selectedWire ? shown.wires.find((w) => w.id === selectedWire) : undefined;
    if (selWire) {
      svg.append(wireLine(selWire.from, { x: selWire.to.x * CELL, y: selWire.to.y * CELL }, 'wire selected'));
    }
    if (gesture?.kind === 'wire') svg.append(...wiringShapes(gesture, board));
    if (ghost) svg.append(ghostShape(ghost));
    drawTester(shown);
    const base = selected ? board.parts.find((p) => p.id === selected) : undefined;
    const key = base ? `p|${base.id}|${base.value ?? ''}` : selWire ? `w|${selWire.id}` : '';
    if (key !== barKey) {
      barKey = key;
      bar.show(base ? { kind: 'part', part: base } : selWire ? { kind: 'wire' } : null);
      slider.show(base ?? null);
    }
    const nowEditing = key !== '';
    if (nowEditing !== editing) {
      editing = nowEditing;
      opts.onEditingChange(editing);
    }
    syncHint();
  };

  /** テスターのピンと吹き出し。値は今の(移動中・スライダ操作中は仮の)盤面の評価から読む。 */
  function drawTester(shown: BoardState): void {
    let diff: string | null = null;
    if (testerOn && pins.length > 0) {
      const view = viewport.getView();
      const box = svg.getBoundingClientRect();
      const visible: Rect = { x0: view.x + 4, y0: view.y + 4, x1: view.x + box.width / view.scale - 4, y1: view.y + box.height / view.scale - 4 };
      const ev = opts.evaluate(shown);
      const readings = pins.map((p) => testerReading(ev, p));
      const taken: Rect[] = pins.map((p) => ({ x0: p.x * CELL - 8, y0: p.y * CELL - 8, x1: p.x * CELL + 8, y1: p.y * CELL + 8 }));
      pins.forEach((p, i) => {
        const text = formatReading(readings[i]);
        const w = calloutWidth(text);
        const at = { x: p.x * CELL, y: p.y * CELL };
        const r = placeCallout(shown, stage.markers, at, w, taken, visible);
        taken.push(r);
        svg.append(
          s(
            'g',
            { class: i === 0 ? 'tester-pin' : 'tester-pin second', 'data-pin': pointKey(p) },
            // 吹き出しがピンから離れたときのために、ピンから吹き出しの一番近い点へ引き出し線を引く
            s('line', {
              x1: at.x,
              y1: at.y,
              x2: Math.min(Math.max(at.x, r.x0), r.x1),
              y2: Math.min(Math.max(at.y, r.y0), r.y1),
              class: 'tester-leader',
            }),
            s('rect', { x: r.x0, y: r.y0, width: w, height: CALLOUT_H, rx: 6, class: 'tester-callout' }),
            s('text', { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 + 4.5, 'text-anchor': 'middle', class: 'tester-text' }, text),
            s('circle', { cx: at.x, cy: at.y, r: 9, class: 'tester-ring' }),
            s('circle', { cx: at.x, cy: at.y, r: 4, class: 'tester-dot' }),
          ),
        );
      });
      if (pins.length === 2) diff = formatDifference(readings[0], readings[1]);
    }
    if (diff !== lastDiff) {
      lastDiff = diff;
      opts.onTesterDiff(diff);
    }
  }

  function setTester(on: boolean): void {
    if (testerOn === on) return;
    testerOn = on;
    if (!on) pins = [];
    if (on) setArmed(null);
    render();
  }

  /** 選択(部品・配線)を外す。トレイに戻る。 */
  function clearSelection(): void {
    selected = null;
    selectedWire = null;
    render();
  }

  /** 配線中の指の位置から、終点(格子点。盤の外なら null)と L 字の線分を決める。 */
  const wirePlan = (g: Extract<Gesture, { kind: 'wire' }>, board: BoardState) => {
    const points = connectionPoints(board, stage.markers);
    const end = wireTarget(points, g.world.x, g.world.y, stage.board.cols, stage.board.rows);
    const segments = end ? planWire(g.from, end, g.axis ?? 'h') : [];
    return { points, end, segments, blocked: end !== null && planBlocked(board, segments) };
  };

  /** 配線中の重ね描き: すべての接続点の印、終点の強調、指に追従する L 字のプレビュー線(置けないときは赤)。 */
  const wiringShapes = (g: Extract<Gesture, { kind: 'wire' }>, board: BoardState): SVGElement[] => {
    const { points, end, segments, blocked } = wirePlan(g, board);
    const out: SVGElement[] = points.map((p) => s('circle', { cx: p.x * CELL, cy: p.y * CELL, r: 11, class: 'conn-point' }));
    if (end) {
      out.push(s('circle', { cx: end.x * CELL, cy: end.y * CELL, r: 13, class: blocked ? 'conn-target invalid' : 'conn-target' }));
      for (const seg of segments) out.push(gridLine(seg.from, seg.to, blocked ? 'wire-preview invalid' : 'wire-preview'));
    } else {
      out.push(wireLine(g.from, g.world, 'wire-preview invalid')); // 盤の外
    }
    return out;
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
    const r = placeCheck(present(), stage, type, x, y, store.getState().save);
    if (!r.ok) {
      flashHint(r.reason);
      return false;
    }
    const next = r.board;
    selected = next.parts[next.parts.length - 1].id;
    selectedWire = null;
    armed = null;
    pushBoard(store, next);
    render();
    opts.onArmedChange();
    return true;
  };

  function rotateSelected(): void {
    if (!selected) return;
    const r = rotateCheck(present(), stage, selected);
    if (!r.ok) {
      bar.notice(r.reason);
      return;
    }
    pushBoard(store, r.board);
  }

  function deleteSelected(): void {
    if (selected) {
      const next = removePart(present(), selected);
      selected = null;
      pushBoard(store, next);
    } else if (selectedWire) {
      const next = removeWire(present(), selectedWire);
      selectedWire = null;
      pushBoard(store, next);
    } else {
      return;
    }
    render();
  }

  // ---- 2 本指の検出: 2 本目が触れたら 1 本指の操作を取り消す ----
  const touches = new Set<number>();
  const abort = (): void => {
    if (!gesture && !override && !ghost) return;
    gesture = null;
    stopAutoPan();
    endPan();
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
    const board = present();
    const scale = viewport.getView().scale;
    const hit = pickTarget(board, stage.markers, w.x, w.y, scale, { selectedId: selected, armed: armed !== null });
    // 接続点、または既存の配線の途中の格子点(分岐)からのドラッグで配線が始まる
    // テスター中は配線も部品の移動も始めない(ドラッグはパン)。部品の本体以外の格子点はピンを立てる対象
    const point = testerOn ? null : hit.kind === 'point' ? hit.point : hit.kind === 'wire' ? hit.branch : null;
    const pin =
      testerOn && !armed && hit.kind !== 'part'
        ? hitConnection(testerPoints(board, stage.markers), w.x, w.y, scale)
        : null;
    const partId = hit.kind === 'part' ? hit.id : null;
    const wireId = hit.kind === 'wire' ? hit.id : null;
    gesture = {
      kind: 'press',
      pointerId: e.pointerId,
      startClient: { x: e.clientX, y: e.clientY },
      partId,
      wireId,
      point,
      pin,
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
    if (gesture?.kind !== 'drag') return;
    const w = toWorld(clientX, clientY);
    const x = gesture.part.x + Math.round((w.x - gesture.startWorld.x) / CELL);
    const y = gesture.part.y + Math.round((w.y - gesture.startWorld.y) / CELL);
    const r = moveCheck(gesture.base, stage, gesture.part.id, x, y);
    if (r.ok) {
      override = r.board;
      ghost = null;
    } else {
      override = null; // 外に出る・重なる位置では元のまま。置けない位置に赤い影を出す
      ghost = { type: gesture.part.type, x, y, rot: gesture.part.rot, valid: false };
    }
    render();
  };

  /** 指が端に近い間、1 フレームごとに表示を動かす(部品の移動中・配線中だけ)。 */
  const autoPanTick = (): void => {
    autoPanFrame = 0;
    if (gesture?.kind !== 'drag' && gesture?.kind !== 'wire') return;
    const r = svg.getBoundingClientRect();
    const d = autoPanDelta({ x: lastClient.x - r.left, y: lastClient.y - r.top }, { w: r.width, h: r.height });
    if (d.dx !== 0 || d.dy !== 0) {
      const before = viewport.getView();
      viewport.panBy(d.dx, d.dy);
      const after = viewport.getView();
      if (after.x !== before.x || after.y !== before.y) updateDrag(lastClient.x, lastClient.y);
    }
    autoPanFrame = requestAnimationFrame(autoPanTick);
  };
  const startAutoPan = (): void => {
    if (!autoPanFrame) autoPanFrame = requestAnimationFrame(autoPanTick);
  };
  const stopAutoPan = (): void => {
    if (autoPanFrame) cancelAnimationFrame(autoPanFrame);
    autoPanFrame = 0;
  };

  const endPan = (): void => svg.classList.remove('panning');

  const onMove = (e: PointerEvent): void => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    lastClient = { x: e.clientX, y: e.clientY };
    if (gesture.kind === 'press') {
      const moved = Math.hypot(e.clientX - gesture.startClient.x, e.clientY - gesture.startClient.y);
      if (moved <= DRAG_START_PX) return;
      const board = present();
      const { partId, point } = gesture;
      if (point) {
        // 接続点からのドラッグ = 配線の開始
        selected = null;
        selectedWire = null;
        gesture = {
          kind: 'wire',
          pointerId: e.pointerId,
          from: point,
          start: toWorld(gesture.startClient.x, gesture.startClient.y),
          world: toWorld(e.clientX, e.clientY),
          axis: null,
        };
        render();
        startAutoPan();
        return;
      }
      const part = !armed && !testerOn && partId ? board.parts.find((p) => p.id === partId) : undefined;
      if (!part) {
        // 何もない所(部品・接続点の外。選択中のトレイの部品があっても同じ)のドラッグ = パン
        gesture = { kind: 'pan', pointerId: e.pointerId, last: gesture.startClient };
        svg.classList.add('panning');
      } else {
        selected = part.id;
        selectedWire = null;
        gesture = {
          kind: 'drag',
          pointerId: e.pointerId,
          part,
          startWorld: toWorld(gesture.startClient.x, gesture.startClient.y),
          base: board,
        };
        startAutoPan();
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
    stopAutoPan();
    endPan();
    if (g.kind === 'pan') return;
    if (g.kind === 'wire') {
      const board = present();
      g.world = toWorld(e.clientX, e.clientY);
      g.axis ??= leadAxis(g.start.x, g.start.y, g.world.x, g.world.y);
      const { end } = wirePlan(g, board);
      // L 字の 2 本も 1 回の操作(履歴 1 件)。部品の本体を通る線・盤の外・重複だけなら何もしない
      const next = end ? tryWirePath(board, stage, g.from, end, g.axis ?? 'h') : null;
      if (next) pushBoard(store, next);
    } else if (g.kind === 'drag') {
      const next = override;
      override = null;
      ghost = null;
      if (next && next !== g.base) pushBoard(store, next);
    } else if (g.pin) {
      pins = togglePin(pins, g.pin);
    } else if (armed) {
      const w = toWorld(e.clientX, e.clientY);
      const at = snapPlacement(w.x, w.y);
      place(armed, at.x, at.y);
    } else {
      selected = g.partId;
      selectedWire = g.wireId;
      if (g.partId) {
        // 部品の本体のダブルタップ(300 ms 以内)で回す
        if (isDoubleTap(lastTap, g.partId, e.timeStamp)) {
          lastTap = null;
          rotateSelected();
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

  // ---- キーボード(デスクトップ) ----
  const onKey = (e: KeyboardEvent): void => {
    if (opts.isLocked?.()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') {
      setArmed(null);
      clearSelection();
    } else if ((selected || selectedWire) && (e.key === 'Delete' || e.key === 'Backspace')) {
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
    setTester,
    isTester: () => testerOn,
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
          ? { type, x: at.x, y: at.y, rot: 0, valid: placeCheck(present(), stage, type, at.x, at.y, store.getState().save).ok }
          : null;
      } else {
        ghost = null;
        if (inside) place(type, at.x, at.y);
      }
      render();
    },
    destroy() {
      stopAutoPan();
      host.removeEventListener('pointerdown', onHostDown, true);
      window.removeEventListener('pointerup', onWindowEnd, true);
      window.removeEventListener('pointercancel', onWindowEnd, true);
      window.removeEventListener('keydown', onKey);
      bar.destroy();
      slider.destroy();
      if (hintTimer !== undefined) clearTimeout(hintTimer);
      bar.el.remove();
    },
  };
}
