// play のヘッダー(戻る・題名・コイン・元に戻す・やり直す・全消去・ヒント・実験室の回路と設定)。play.ts が 400 行を超えないように分けた(T104)。
import type { StageDef } from '../../stages/types';
import { displayNo } from '../../stages/worlds';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import { practiceTag } from '../practiceTag';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import { gotoShop, gotoStageSelect } from '../state';
import { reenterLab } from './customMaker';
import type { AppStore } from '../state';
import { SHORTCUTS } from './playKeys';

export interface PlayHeader {
  header: HTMLElement;
  undo: HTMLButtonElement;
  redo: HTMLButtonElement;
  clear: HTMLButtonElement;
  hintButton: HTMLButtonElement;
  /** 実験室だけ(T92・T94)。 */
  settingsButton: HTMLButtonElement | null;
  filesButton: HTMLButtonElement | null;
  /** ブラックボックスの面だけ(T106): 「答える」と「測った回数 N / M」。 */
  answerButton: HTMLButtonElement | null;
  measureCount: HTMLElement | null;
  coins: ReturnType<typeof createCoinChip>;
}

/** ヘッダーを作る。戻るボタン(一覧へ)とコイン(ショップへ)はここでつなぐ。 */
export function createPlayHeader(stage: StageDef, store: AppStore): PlayHeader {
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '一覧へ戻る' }, '←');
  back.addEventListener('click', () => (stage.id === CUSTOM_PREVIEW_ID ? reenterLab(store) : gotoStageSelect(store))); // 試しの面からは問題を作る実験室へ(T109)
  const undo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '元に戻す', title: `元に戻す (${SHORTCUTS.undo})` }, '↶');
  const redo = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': 'やり直す', title: `やり直す (${SHORTCUTS.redo})` }, '↷');
  const clear = h('button', { class: 'btn', type: 'button' }, '全消去');
  const hintButton = h('button', { class: 'btn', type: 'button' }, 'ヒント');
  const settingsButton = stage.lab ? h('button', { class: 'btn', type: 'button', 'data-action': 'lab-settings' }, '⚙ 設定') : null;
  const filesButton = stage.lab ? h('button', { class: 'btn', type: 'button', 'data-action': 'lab-files' }, '📁 回路') : null;
  const answerButton = stage.blackBox ? h('button', { class: 'btn btn-primary answer-button', type: 'button', 'data-action': 'answer' }, '答える') : null;
  const measureCount = stage.blackBox ? h('span', { class: 'measure-count', 'aria-live': 'polite' }) : null;
  const coins = createCoinChip(store.getState().save.coins, () => gotoShop(store, stage.id));
  const header = h(
    'header',
    { class: 'header' },
    back,
    h('h1', { class: 'header-title' }, stage.lab || stage.id === CUSTOM_PREVIEW_ID ? stage.title : `面 ${displayNo(stage.id)} ${stage.title}`, stage.practice ? practiceTag() : null),
    coins.el,
    measureCount,
    undo,
    redo,
    clear,
    hintButton,
    answerButton,
    filesButton,
    settingsButton,
  );
  return { header, undo, redo, clear, hintButton, settingsButton, filesButton, answerButton, measureCount, coins };
}
