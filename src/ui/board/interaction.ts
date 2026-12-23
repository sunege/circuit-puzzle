import { EMPTY_BOARD } from '../../board/model';
import type { BoardState, PartType } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import type { PlaybackView } from '../playback';
import type { StageDef } from '../../stages/types';
import { movableFixedPartIds } from '../../stages/fixtures';
import type { AppStore } from '../state';
import type { TraySink } from '../tray';
import type { InteractionCtx } from './context';
import { createGestures } from './gesture';
import { createProbeEdit } from './probeEdit';
import { pruneSelection } from './multiSelect';
import { drawOverlay } from './overlay';
import { createSelection } from './selection';
import { selectableForRepair } from './repair';
import { createTesterMode } from './testerMode';
import type { PinTool } from './testerMode';
import { createTouchAid } from './touchAidLayer';
import { createScopeMode } from './scopeMode';
import type { ScopePins } from '../scopeModel';
import { lastClip } from '../lastClip';
import type { Viewport } from './viewport';

export interface InteractionOptions {
  svg: SVGSVGElement;
  /** 盤面を載せている要素(.board-area)。2 本指の検出に使い、選んだ部品のツールバー(`.part-toolbar`)を入れる。 */
  host: HTMLElement;
  /** ツールバーを重ねない要素(右下のボタン群・上端のバナー)。置き直すたびに呼ぶ。隠れている要素は無視する。 */
  toolbarAvoid?(): Element[];
  store: AppStore;
  stage: StageDef;
  viewport: Viewport;
  /** 盤面(履歴の現在値、または移動中の仮の盤面)を svg に描く。 */
  draw(board: BoardState, movingIds?: ReadonlySet<string>): void;
  /** 「トレイで選んだ部品」が変わったとき(トレイの見た目を直すために)呼ばれる。 */
  onArmedChange(): void;
  /** 盤面の操作の案内(「盤面をタップして置く」・置けなかった理由)。null で消す。盤の上端のバナーに出す。 */
  onHint(message: string | null, warn: boolean): void;
  /** true の間は盤面のキー操作(Delete・R)を受け付けない(測定の演出中)。 */
  isLocked?(): boolean;
  /** テスター用: 盤面(固定部品込み)の評価。同じ盤面の参照なら再計算しない実装を渡す。 */
  evaluate(board: BoardState): Evaluation;
  /** 「範囲」「消す」・テスター(ピンを立てる状態・ピンの数)が(1 回きりの範囲選択の終わりやトレイの選択などで)内部から切り替わったとき呼ばれる。ボタンの見た目を直す。 */
  onToolChange(): void;
  /** テスターのピンが 2 本のときの「2 点の差」の文字(それ以外は null)。変わったときだけ呼ばれる。 */
  onTesterDiff(text: string | null): void;
  /** オシロのピンが変わったとき(T257。グラフの線と「オシロのピンを外す」を直す)。 */
  onScopeChange?(): void;
  /** 動かせない固定部品の本体をタップしたとき(部品カードを開く。T62)。 */
  onFixedPartTap?(type: PartType): void;
  /** 動かせる固定部品のツールバーの「? 説明」(部品カードを開く。T88)。 */
  onPartCard?(type: PartType): void;
  /** 実験室で選んだ信号源のツールバーの「設定」(その部品の波の形・大きさ・速さのシートを開く。T89)。 */
  onSourceSettings?(partId: string): void;
  /** 盤面と重ね描きを描き終えるたびに(はじめの案内の層を足す。T63)。部品を選んでいる・配線中かを渡す。 */
  onRendered?(state: { armed: boolean; wiring: boolean }): void;
  /**
   * 部品・配線・OUT のタグをドラッグしている間 true、指を離す(取り消す)と false(変わったときだけでなく描くたびに呼ばれる)。
   * ドラッグ中の仮の盤面は評価を休ませ、指を離してから 1 回だけ評価する(重い面でカクつかないように)。
   */
  onMoving?(moving: boolean): void;
}

export interface BoardInteraction extends TraySink {
  /** 盤面と重ね描き(選択・置く位置の影)を描き直す。履歴が変わったときに呼ぶ。 */
  render(): void;
  /** テスターの「ピンを立てる」状態の入り切り。切ってもピンは盤に刺したまま残る(T123)。 */
  setTester(on: boolean): void;
  /** ピンを立てる状態か。 */
  isTester(): boolean;
  /** 刺しているテスターのピンの数(0〜2)。 */
  testerPins(): number;
  /** 「ピンを外す」: テスターのピンを全部外す。 */
  clearTesterPins(): void;
  /** オシロの「ピンを立てる」状態の入り切り(T257)。テスターとは同時に 1 つだけ。切ってもピンは残る。 */
  setScope(on: boolean): void;
  isScope(): boolean;
  /** オシロのピン(チャンネルごとの点)。 */
  scopePins(): ScopePins;
  /** 「オシロのピンを外す」。 */
  clearScopePins(): void;
  /** 再生の段階と時刻(再生の行を閉じたら null)。一時停止の間、テスターは止めた時刻の電圧を読む(T86)。 */
  setPlayback(view: PlaybackView | null): void;
  /** 「範囲」(select)・「消す」(erase)の入り切り。入れると選択・トレイの選択は外れる。null で切る。 */
  setTool(tool: 'select' | 'erase' | null): void;
  getTool(): 'select' | 'erase' | null;
  /** 実験室の「測定点」(押すと盤のタップで測定点を置く状態。T90)。足せないときは入らない。 */
  setProbeArmed(on: boolean): void;
  isProbeArmed(): boolean;
  /** 測定点をもう 1 つ足せるか(実験室で消えている測定点があるか)。 */
  canAddProbe(): boolean;
  /** 選んでいる部品・配線・範囲・トレイの選択・道具があるか(Esc で先に外すものがあるか。T84)。 */
  hasSelection(): boolean;
  /** 選んでいる部品・配線をコピーする(T254)。コピーしたら true。 */
  copy(): boolean;
  /** コピーしたものを貼る(T254)。貼れたら true。 */
  paste(): boolean;
  /** 貼れるものをコピー済みか。 */
  canPaste(): boolean;
  destroy(): void;
}

/**
 * 盤面のポインタ操作(部品の配置・選択・移動・回転・削除)。
 * - 1 本指/マウス: 部品の本体をタップで選択、ドラッグで移動(格子点にスナップ)。
 *   何もない所からのドラッグは盤面のパン(トレイで選択中も同じ。6 px 未満はタップ)。
 *   部品・配線のドラッグ中は、指が表示領域の端から 32 px 以内に入ると、その向きへ自動でパンする(盤の縁で止まる。指が領域の外にある間は動かない)。
 * - 「範囲」がオン、または Shift + ドラッグ: 何もない所からのドラッグで長方形を引き、完全に入った部品と配線をまとめて選ぶ。
 *   配線のダブルタップ: つながった配線をまとめて選ぶ。「消す」がオン: なぞった配線をまとめて消す(部品は消さない)。
 * - トレイからのドラッグ、またはトレイをタップして盤面をタップで置く。
 * - 2 本目の指が触れたら 1 本指の操作を取り消す(ピンチ・スクロールは viewport が扱う)。
 * 編集は 1 操作ごとに履歴へ 1 回積む。createViewport より後に作ること(登録順に依存する)。
 *
 * 中身は gesture(ポインタ)・selection(選択・ツールバー・キー)・testerMode(テスター)・
 * overlay(重ね描き)に分かれ、context.ts の InteractionCtx で状態を共有する。ここは組み立てるだけ。
 */
export function createBoardInteraction(opts: InteractionOptions): BoardInteraction {
  const { svg, store, stage } = opts;
  const movable = movableFixedPartIds(stage); // 選べる固定部品(動かせる電源。T88)
  const ctx: InteractionCtx = {
    opts,
    present: () => store.getState().play?.history.present ?? EMPTY_BOARD,
    render: () => render(),
    selected: null,
    selectedWire: null,
    multi: null,
    tool: null,
    rect: null,
    erasing: null,
    armed: null,
    probeArmed: false,
    selectedMarker: null,
    override: null,
    ghost: null,
    moveGhost: null,
    markerGhost: null,
    pausedAt: null,
  };
  const selection = createSelection(ctx);
  const tester = createTesterMode(ctx);
  const scope = createScopeMode(ctx);
  // 盤のタップは、オンのほう(テスターかオシロ)にピンを立てる。立てられる点はどちらも同じ
  const pinTool: PinTool = {
    isOn: () => tester.isOn() || scope.isOn(),
    setOn(on) {
      tester.setOn(on && tester.isOn());
      scope.setOn(on && scope.isOn());
    },
    pinAt: tester.pinAt,
    pinOnPart: tester.pinOnPart,
    hiddenAt: tester.hiddenAt,
    toggle: (p) => (scope.isOn() ? scope.toggle(p) : tester.toggle(p)),
  };
  const probes = createProbeEdit(ctx, selection.flash);
  const gestures = createGestures(ctx, selection, pinTool, probes);
  const touchAid = createTouchAid(svg); // 指のドラッグの拡大鏡とガイド線(T375)

  function render(): void {
    const board = ctx.present();
    probes.prune(board);
    if (ctx.selected && !board.parts.some((p) => p.id === ctx.selected && (!p.fixed || movable.has(p.id) || selectableForRepair(ctx, p)))) ctx.selected = null;
    if (ctx.selectedWire && !board.wires.some((w) => w.id === ctx.selectedWire)) ctx.selectedWire = null;
    if (ctx.multi) ctx.multi = pruneSelection(board, ctx.multi);
    const shown = ctx.override ?? board;
    // 動かしている(仮の盤面で位置や値が変わっている)部品
    const moved = new Set(shown.parts.filter((p) => board.parts.find((q) => q.id === p.id) !== p).map((p) => p.id));
    opts.draw(shown, moved);
    drawOverlay(
      svg,
      stage,
      { selected: ctx.selected, selectedWire: ctx.selectedWire, wiring: gestures.wiring(), ghost: ctx.ghost, moveGhost: ctx.moveGhost, markerGhost: ctx.markerGhost, selectedMarker: ctx.selectedMarker, multi: ctx.multi, rect: ctx.rect, erasing: ctx.erasing },
      board,
      shown,
    );
    touchAid.draw(gestures.dragging(), { stage, board, shown, ghost: ctx.ghost, markerGhost: ctx.markerGhost });
    scope.draw();
    tester.draw(shown);
    gestures.drawHover();
    selection.sync(board, gestures.moving());
    probes.sync(board);
    opts.onRendered?.({ armed: ctx.armed !== null, wiring: gestures.wiring() !== null });
    opts.onMoving?.(gestures.moving());
  }

  /** テスター・オシロのピンを立てる状態の入り切り。片方をオンにすると、もう片方は切れる(ピンは残る)。 */
  function setPinTool(which: 'tester' | 'scope', on: boolean): void {
    const mode = which === 'tester' ? tester : scope;
    const other = which === 'tester' ? scope : tester;
    if (mode.isOn() === on) return;
    mode.setOn(on);
    if (on) {
      other.setOn(false);
      // テスター中は選択とツールバーを出さない
      ctx.selected = null;
      ctx.selectedWire = null;
      ctx.multi = null;
      ctx.selectedMarker = null;
      ctx.probeArmed = false;
      selection.setArmed(null);
    }
    render();
  }

  function setPlayback(view: PlaybackView | null): void {
    const at = view?.phase === 'paused' ? view.t : null;
    if (at === ctx.pausedAt) return;
    ctx.pausedAt = at;
    if (tester.pinCount() > 0) render();
  }

  /** ピンを立てる状態で置く・道具を使い始めたら、ピンを残してオフにする(T123)。 */
  function leavePlacing(): void {
    if (!pinTool.isOn()) return;
    pinTool.setOn(false);
    opts.onToolChange();
  }

  function setTool(tool: 'select' | 'erase' | null): void {
    if (ctx.tool === tool) return;
    ctx.tool = tool;
    if (tool) {
      ctx.selected = null;
      ctx.selectedWire = null;
      ctx.multi = null;
      selection.setArmed(null);
    }
    render();
  }

  window.addEventListener('keydown', selection.onKey);

  render();

  return {
    render,
    setTester: (on) => setPinTool('tester', on),
    setScope: (on) => setPinTool('scope', on),
    isScope: () => scope.isOn(),
    scopePins: () => scope.pins(),
    clearScopePins() {
      scope.clear();
      render();
    },
    setPlayback,
    isTester: () => tester.isOn(),
    testerPins: () => tester.pinCount(),
    clearTesterPins() {
      tester.clear();
      render();
    },
    setTool,
    getTool: () => ctx.tool,
    getArmed: () => ctx.armed,
    setProbeArmed: probes.setArmed,
    isProbeArmed: () => ctx.probeArmed,
    canAddProbe: () => probes.canAdd(ctx.present()),
    hasSelection: () => ctx.selectedMarker !== null || ctx.probeArmed || ctx.selected !== null || ctx.selectedWire !== null || ctx.multi !== null || ctx.armed !== null || ctx.tool !== null,
    copy: () => selection.copy(),
    paste() {
      leavePlacing();
      return selection.paste();
    },
    canPaste: () => lastClip() !== null,
    setArmed(key) {
      if (key) leavePlacing();
      selection.setArmed(key);
    },
    trayDrag(key, phase, x, y) {
      if (phase !== 'cancel') leavePlacing();
      gestures.trayDrag(key, phase, x, y);
    },
    destroy() {
      touchAid.destroy();
      gestures.destroy();
      window.removeEventListener('keydown', selection.onKey);
      probes.destroy();
      selection.destroy();
    },
  };
}
