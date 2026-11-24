import { EMPTY_BOARD, clearBoard, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { createHistory, push, redo, undo } from '../board/history';
import type { History } from '../board/history';
import { getStage } from '../stages';
import { createStore } from './store';
import type { Store } from './store';

export type ScreenId = 'stageSelect' | 'play' | 'shop';

/** プレイ中の状態。history.present は固定部品込みの盤面。 */
export interface PlayState {
  stageId: number;
  history: History<BoardState>;
}

export interface AppState {
  screen: ScreenId;
  play: PlayState | null;
}

export type AppStore = Store<AppState>;

/** 画面モジュールの形。戻り値の関数で後片付けする。 */
export type MountScreen = (root: HTMLElement, store: AppStore) => () => void;

export const createAppStore = (): AppStore => createStore<AppState>({ screen: 'stageSelect', play: null });

export function gotoStageSelect(store: AppStore): void {
  store.setState(() => ({ screen: 'stageSelect', play: null }));
}

export function gotoShop(store: AppStore): void {
  store.setState(() => ({ screen: 'shop', play: null }));
}

/** 面を最初からやり直す形で開く(固定部品だけの盤面)。 */
export function gotoStage(store: AppStore, stageId: number): void {
  const stage = getStage(stageId);
  store.setState(() => ({
    screen: 'play',
    play: { stageId, history: createHistory(withFixedParts(stage.fixedParts, EMPTY_BOARD)) },
  }));
}

/** 開発用: その面の想定解(固定部品込み)を盤面に読み込む。 */
export function loadReference(store: AppStore, stageId: number): void {
  const stage = getStage(stageId);
  store.setState(() => ({
    screen: 'play',
    play: { stageId, history: createHistory(withFixedParts(stage.fixedParts, stage.reference)) },
  }));
}

/** 盤面の編集を履歴に積む(1 操作 = 1 回)。同じ盤面なら何もしない。 */
export function pushBoard(store: AppStore, board: BoardState): void {
  store.setState((s) => (s.play ? { ...s, play: { ...s.play, history: push(s.play.history, board) } } : s));
}

/** 元に戻す。戻れなければ何もしない。 */
export function undoBoard(store: AppStore): void {
  store.setState((s) => (s.play ? { ...s, play: { ...s.play, history: undo(s.play.history) } } : s));
}

/** やり直す。やり直せなければ何もしない。 */
export function redoBoard(store: AppStore): void {
  store.setState((s) => (s.play ? { ...s, play: { ...s.play, history: redo(s.play.history) } } : s));
}

/** 固定部品以外を全部消す(履歴に 1 件積むので、元に戻せる)。消すものがなければ何もしない。 */
export function clearAll(store: AppStore): void {
  const board = store.getState().play?.history.present;
  if (!board || (board.wires.length === 0 && board.parts.every((p) => p.fixed))) return;
  pushBoard(store, clearBoard(board));
}
