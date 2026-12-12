import { withoutFixedWires } from '../board/fixed';
import { resetRepairs } from '../stages/fault';
import { EMPTY_BOARD, clearBoard, normalizeWires } from '../board/model';
import type { ItemKey } from '../board/items';
import type { BoardState } from '../board/model';
import { createInitialSave, enterStage, fitBoardToStock, saveLabBoard, saveStageBoard } from '../game/progress';
import type { SaveData } from '../game/progress';
import { createHistory, push, redo, undo } from '../board/history';
import type { History } from '../board/history';
import { getStage } from '../stages';
import { isStaleBoard, restoreFixtures } from '../stages/fixtures';
import { withPlayerFixtures } from '../stages/types';
import { customIndexOf } from '../stages/custom';
import { CUSTOM_PREVIEW_ID } from '../stages/customDraft';
import { setDynamicStage } from '../stages/dynamic';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE_ID, fitLabBoard, labInitialBoard, labStageFor, migrateLabBoard } from '../stages/lab';
import { applyLearned } from '../learn/progress';
import { getLesson } from '../learn/chapters';
import { getLessonStage, isLessonStageId } from '../learn/stages';
import { createStore } from './store';
import type { Store } from './store';

export type ScreenId = 'stageSelect' | 'play' | 'shop' | 'learn' | 'labExamples';

/** 学ぶの一覧へ来たときに合わせる位置(T236)。章の見出しを上に、または単元の行を中ほどに。 */
export type LearnFocus = { chapter: number } | { lesson: string };

/** 「学ぶ」の画面の状態(T142)。lessonId が null なら一覧。card は今のカード(cards.length はまとめ)。done はこの訪問で済んだカード。 */
export interface LearnState {
  lessonId: string | null;
  card: number;
  done: number[];
  /** 一覧で合わせる位置(一覧が使ったら消す。T236)。 */
  focus?: LearnFocus;
  /** パズルの面のヒントから来たとき、戻る先の面(T237)。単元の中・次の単元では保ち、一覧へ行くと消える。 */
  returnStage?: number;
}

/** プレイ中の状態。history.present は固定部品込みの盤面。 */
export interface PlayState {
  stageId: number;
  history: History<BoardState>;
  /** 面に入ったときにもらった素子(トースト用。なければ {})。 */
  granted: Record<ItemKey, number>;
  /** 前回の盤面を復元して始めたか(復元した盤面がクリア圏内でも結果シートは出さない)。 */
  restored: boolean;
}

export interface AppState {
  screen: ScreenId;
  play: PlayState | null;
  /** 「学ぶ」の状態(screen が 'learn' のときだけ)。 */
  learn: LearnState | null;
  /** 進行データ。変わるたびに app.ts が保存する。 */
  save: SaveData;
  /** ショップに来る前にいた面(戻るボタンで戻る先)。一覧から来たなら null。 */
  shopFrom: number | null;
  /** 一覧に出す知らせ(URL の回路を開けなかった理由など。T96)。 */
  notice?: string;
  /** 一覧に戻ったとき、中ほどに見せるカードの面の id(直前に遊んだ面。T205)。一覧が使ったら消す。 */
  selectFocus?: number;
  /** 机のキットから回路例を開いたときの欄の id(その欄を上に出し、「←」はホームへ)。回路例の画面だけで使う。 */
  labExamplesFocus?: number;
  /** 最後に開いていたホームのタブ。実験室・一覧から来たショップの「←」はここへ戻る(T239)。 */
  home: HomeTab;
}

export type HomeTab = 'puzzle' | 'learn';

export type AppStore = Store<AppState>;

/** 画面モジュールの形。戻り値の関数で後片付けする。 */
export type MountScreen = (root: HTMLElement, store: AppStore) => () => void;

export const createAppStore = (save: SaveData = createInitialSave()): AppStore =>
  createStore<AppState>({ screen: 'stageSelect', play: null, learn: null, save, shopFrom: null, home: 'puzzle' });

/** 一覧に戻る。play から来たときは、その面(実験室・自作・単元の面は除く)を selectFocus に覚える(T205・T239)。 */
export function gotoStageSelect(store: AppStore): void {
  store.setState((s) => {
    const id = s.play?.stageId;
    const focus =
      id !== undefined && s.screen === 'play' && id !== LAB_STAGE_ID && id !== CUSTOM_PREVIEW_ID && customIndexOf(id) === null && !isLessonStageId(id) ? id : undefined;
    return { ...s, screen: 'stageSelect', play: null, learn: null, shopFrom: null, selectFocus: focus, home: 'puzzle' };
  });
}

/** 回路例の一覧へ(T243)。実験室からは盤を先に保存する。机のキットからは focus に欄の id を渡す。ホームのタブは変えない。 */
export function gotoLabExamples(store: AppStore, focus?: number): void {
  const play = store.getState().play;
  if (play?.stageId === LAB_STAGE_ID) saveBoardNow(store, LAB_STAGE_ID, play.history.present);
  store.setState((s) => ({ ...s, screen: 'labExamples', play: null, shopFrom: null, labExamplesFocus: focus }));
}

/** 回路例の一覧から実験室へ(ホームのタブは変えない)。 */
export function leaveLabExamples(store: AppStore): void {
  const home = store.getState().home;
  gotoStage(store, LAB_STAGE_ID);
  store.setState((s) => (s.home === home ? s : { ...s, home }));
}

/** 回路例の一覧の「←」: 机から来たならホームへ、実験室から来たなら実験室へ。 */
export function backFromLabExamples(store: AppStore): void {
  if (store.getState().labExamplesFocus !== undefined) gotoHome(store);
  else leaveLabExamples(store);
}

/** 最後に開いていたホームのタブ(パズルの一覧か学ぶの一覧)へ戻る(T239)。 */
export function gotoHome(store: AppStore): void {
  if (store.getState().home === 'learn') gotoLearn(store);
  else gotoStageSelect(store);
}

/** 同じ面を入り直す(実験室の設定・回路の読み込みなど)。いったん一覧を通すが、ホームのタブは変えない(T239)。 */
export function reenterStage(store: AppStore, stageId: number): void {
  const home = store.getState().home;
  gotoStageSelect(store);
  gotoStage(store, stageId);
  store.setState((s) => (s.home === home ? s : { ...s, home }));
}

/** 一覧が selectFocus を使い終わったら消す(T205)。 */
export function clearSelectFocus(store: AppStore): void {
  store.setState((s) => (s.selectFocus === undefined ? s : { ...s, selectFocus: undefined }));
}

/**
 * 「学ぶ」を開く。lessonId が null なら単元の一覧、あればその単元の最初のカードから(T142)。
 * 一覧へ行くとき、focusChapter があればその章の見出しへ、単元から戻るならその単元の行へ合わせる(T236)。
 * returnStage は単元を開くときだけ覚える(ヒントから来た面・次の単元へ引き継ぐ面。T237)。一覧へ行くと消える。
 */
export function gotoLearn(store: AppStore, lessonId: string | null = null, focusChapter?: number, returnStage?: number): void {
  store.setState((s) => {
    const from = s.learn?.lessonId;
    const focus: LearnFocus | undefined =
      lessonId !== null ? undefined : focusChapter !== undefined ? { chapter: focusChapter } : from ? { lesson: from } : undefined;
    const back = lessonId !== null && returnStage !== undefined ? { returnStage } : {};
    return { ...s, screen: 'learn', play: null, shopFrom: null, home: 'learn', learn: { lessonId, card: 0, done: [], ...(focus ? { focus } : {}), ...back } };
  });
}

/** 単元から、ヒントで来た元の面へ戻る(盤面は来る前に保存済みなので gotoStage が戻す)。learn は null に。戻る先がなければ一覧へ(T237)。 */
export function returnToStage(store: AppStore): void {
  const id = store.getState().learn?.returnStage;
  if (id === undefined) {
    gotoLearn(store);
    return;
  }
  gotoStage(store, id);
  store.setState((s) => (s.learn ? { ...s, learn: null } : s));
}

/** 一覧が learn.focus を使い終わったら消す(T236)。 */
export function clearLearnFocus(store: AppStore): void {
  store.setState((s) => {
    if (!s.learn?.focus) return s;
    const { focus: _used, ...learn } = s.learn;
    return { ...s, learn };
  });
}

export function setLearnCard(store: AppStore, card: number): void {
  store.setState((s) => (s.learn && s.learn.card !== card ? { ...s, learn: { ...s.learn, card } } : s));
}

/** カードを「済み」にする(重ならない)。 */
export function markCardDone(store: AppStore, card: number): void {
  store.setState((s) => (s.learn && !s.learn.done.includes(card) ? { ...s, learn: { ...s.learn, done: [...s.learn.done, card] } } : s));
}

/** 今の単元を修了にして、増えたコインを返す(2 回目からは 0)。 */
export function finishLesson(store: AppStore): number {
  const id = store.getState().learn?.lessonId;
  if (!id) return 0;
  getLesson(id); // 未知の id は例外
  const { save, coinsEarned } = applyLearned(store.getState().save, id);
  if (coinsEarned > 0) updateSave(store, () => save);
  return coinsEarned;
}

/**
 * ショップを開く。面の中から来たときは from にその面の id を渡す(戻るボタンでその面へ戻る)。
 * 面から来たときは play(盤面と履歴)を残す。それ以外は消す。
 */
export function gotoShop(store: AppStore, from: number | null = null): void {
  store.setState((s) => ({
    ...s,
    screen: 'shop',
    play: from !== null && s.play?.stageId === from ? s.play : null,
    shopFrom: from,
  }));
}

/** ショップの戻るボタン: 来た面か、来たときのホームのタブへ(T239)。 */
export function leaveShop(store: AppStore): void {
  const { shopFrom: from, play } = store.getState();
  if (from === null) gotoHome(store);
  else if (play && play.stageId === from) {
    // 盤面と履歴はそのまま。支給のトーストはもう出さない。
    store.setState((s) => (s.play ? { ...s, screen: 'play', shopFrom: null, play: { ...s.play, granted: {} } } : s));
  } else gotoStage(store, from);
}

/**
 * 面に入る。初登場の素子があれば支給し、前回の盤面があれば(手持ちに収まる範囲で)復元する。
 * なければ固定部品だけの盤面から始める。
 */
export function gotoStage(store: AppStore, stageId: number): void {
  const labSettings = stageId === LAB_STAGE_ID ? store.getState().save.lab?.settings ?? DEFAULT_LAB_SETTINGS : undefined;
  if (labSettings) setDynamicStage(labStageFor(labSettings)); // 実験室の設定から面を作る(T91)
  const stage = getStage(stageId);
  store.setState((s) => {
    const { save, granted } = enterStage(s.save, stage);
    const saved = stage.lab ? save.lab?.board : save.stages[stageId]?.lastBoard;
    // 面の作り直しで別の面の盤になった保存は使わず、初めの盤から始める(T201)
    const last = saved && !stage.lab && isStaleBoard(stage, saved) ? undefined : saved;
    // 実験室の古い盤面(固定の電池・信号源)はふつうの部品に移す。保存がなければ初めの盤面(T89)。盤に入らない物は捨てる(T91)
    const kept = last && stage.lab ? fitLabBoard(migrateLabBoard(last, save.lab?.source), labSettings ?? DEFAULT_LAB_SETTINGS) : last;
    const base = kept
      ? normalizeWires(withoutFixedWires(fitBoardToStock(save, stage, kept)))
      : stage.lab ? labInitialBoard(labSettings) : EMPTY_BOARD;
    // 動かせない固定部品・OUT が面の定義と違えば戻す(T87)
    const board = restoreFixtures(stage, withPlayerFixtures(stage, base));
    return {
      screen: 'play',
      shopFrom: null,
      home: s.home,
      learn: s.learn, // 単元の面から単元へ戻れるように残す(T144)
      save,
      play: {
        stageId,
        history: createHistory(board),
        granted,
        restored: last !== undefined,
      },
    };
  });
}

/** 単元の面(800〜899)を遊ぶ。`learn` は残るので、`returnToLesson` で同じカードへ戻れる(T144)。 */
export function gotoLessonStage(store: AppStore, stageId: number): void {
  setDynamicStage(getLessonStage(stageId));
  gotoStage(store, stageId);
}

/** 単元の面から単元の画面へ戻る。solved なら今のカードを済みにする。learn がなければ単元の一覧へ(T144)。 */
export function returnToLesson(store: AppStore, solved: boolean): void {
  if (!store.getState().learn) {
    gotoLearn(store);
    return;
  }
  store.setState((s) => {
    if (!s.learn) return s;
    const { card, done } = s.learn;
    const nextDone = solved && !done.includes(card) ? [...done, card] : done;
    return { ...s, screen: 'learn', play: null, shopFrom: null, learn: { ...s.learn, done: nextDone } };
  });
}

/** 開発用: その面の想定解(固定部品込み)を盤面に読み込む。 */
export function loadReference(store: AppStore, stageId: number): void {
  const stage = getStage(stageId);
  store.setState((s) => ({
    ...s,
    screen: 'play',
    shopFrom: null,
    play: {
      stageId,
      history: createHistory(withPlayerFixtures(stage, stage.reference)),
      granted: {},
      restored: false,
    },
  }));
}

/** 進行データを差し替える(買う・売る・読み込みなど)。 */
export function updateSave(store: AppStore, update: (save: SaveData) => SaveData): void {
  store.setState((s) => {
    const save = update(s.save);
    return save === s.save ? s : { ...s, save };
  });
}

/** 盤面を進行データの lastBoard に保存する(未クリアでも)。 */
export function saveBoardNow(store: AppStore, stageId: number, board: BoardState): void {
  // 問題を作る途中の試し・自作の問題・単元の面の盤面はセーブに入れない(T109・T110・T144)
  if (stageId === CUSTOM_PREVIEW_ID || customIndexOf(stageId) !== null || isLessonStageId(stageId)) return;
  updateSave(store, (save) => (stageId === LAB_STAGE_ID ? saveLabBoard(save, board) : saveStageBoard(save, stageId, board)));
}

/** 開発用: コインを足す。 */
export function addCoins(store: AppStore, n: number): void {
  updateSave(store, (save) => ({ ...save, coins: Math.max(0, save.coins + n) }));
}

/** デバッグ用の全開放を付け外しする(T79)。 */
export function setUnlockAll(store: AppStore, on: boolean): void {
  updateSave(store, (save) => {
    const next: SaveData = { ...save };
    if (on) next.debugUnlockAll = true;
    else delete next.debugUnlockAll;
    return next;
  });
}

/** 開発用: 進行データを初期状態に戻して一覧へ。 */
export function resetSave(store: AppStore): void {
  store.setState(() => ({ screen: 'stageSelect', play: null, learn: null, shopFrom: null, home: 'puzzle', save: createInitialSave() }));
}

/** 盤面の編集を履歴に積む(1 操作 = 1 回)。同じ盤面なら何もしない。 */
export function pushBoard(store: AppStore, board: BoardState): void {
  store.setState((s) => (s.play ? { ...s, play: { ...s.play, history: push(s.play.history, board) } } : s));
}

/** 今の盤面を履歴に積まず差し替える(信号源のシートを開いている間の変更を 1 件にまとめる。T89)。 */
export function replaceBoard(store: AppStore, board: BoardState): void {
  store.setState((s) => (s.play ? { ...s, play: { ...s.play, history: { ...s.play.history, present: board } } } : s));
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

/** 故障の面の「最初から」: 交換をすべて元に戻し、回数も 0 に戻す(履歴には積まない。T245)。 */
export function resetFaultRepairs(store: AppStore): void {
  const board = store.getState().play?.history.present;
  if (board) replaceBoard(store, resetRepairs(board));
}

/** 一覧の知らせを出す・消す(T96)。 */
export function setNotice(store: AppStore, notice: string | null): void {
  store.setState(({ notice: _old, ...s }) => (notice === null ? s : { ...s, notice }));
}
