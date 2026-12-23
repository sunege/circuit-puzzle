// play のヘッダー(戻る・題名・コイン・ヒント・電卓・実験室の回路と設定)。play.ts が 400 行を超えないように分けた(T104)。
import type { StageDef } from '../../stages/types';
import { displayNo } from '../../stages/worlds';
import { createCoinChip } from '../coins';
import { headerIcon } from '../deskIcons';
import { h } from '../dom';
import { practiceTag } from '../practiceTag';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import { gotoHome, gotoShop, gotoStageSelect, returnToLesson } from '../state';
import { reenterLab } from './customMaker';
import type { AppStore } from '../state';
import { createNextStageButton } from './nextStageButton';
import type { NextStageButton } from './nextStageButton';
import { ownsGood } from '../../game/goods';

export interface PlayHeader {
  header: HTMLElement;
  hintButton: HTMLButtonElement;
  /** クリアした面だけに出す「解説」。出し隠しは explainControl.ts(T343)。 */
  explainButton: HTMLButtonElement;
  /** 実験室だけ(T92・T94)。 */
  settingsButton: HTMLButtonElement | null;
  filesButton: HTMLButtonElement | null;
  /** 実験室の「📚 回路例」(T243)。 */
  examplesButton: HTMLButtonElement | null;
  /** ブラックボックスの面だけ(T106): 「答える」と「測った回数 N / M」。 */
  answerButton: HTMLButtonElement | null;
  measureCount: HTMLElement | null;
  /** 回路の電卓を持っているときだけ(T187)。 */
  calcButton: HTMLButtonElement | null;
  /** 単元の面などコインを出さない面は null(T179)。 */
  coins: ReturnType<typeof createCoinChip> | null;
  /** クリアした面だけに出す「次へ ›」。セーブが変わったら sync を呼ぶ。 */
  nextStage: NextStageButton;
}

/** ヘッダーの題。単元の面は「練習: 〜」(T144)、実験室・自作は題だけ、ほかは面の番号つき。 */
function headerTitle(stage: StageDef): (string | HTMLElement)[] {
  if (stage.lesson) return [stage.blackBox ? stage.title : `練習: ${stage.title}`]; // 箱の面はボタンが多く、題に幅を残すため「練習: 」を付けない(T179)
  if (stage.lab || stage.custom) return [stage.title];
  // 「ステージ N」は小さな札にして題の上の行に置く(T272。ヘッダーの題は幅が約 100 px で、同じ行に置くと題が切れる)
  return [h('span', { class: 'header-no' }, `ステージ ${displayNo(stage.id)}`), ` ${stage.title}`];
}

/** ヘッダーを作る。戻るボタン(一覧へ)とコイン(ショップへ)はここでつなぐ。 */
export function createPlayHeader(stage: StageDef, store: AppStore): PlayHeader {
  const lesson = stage.lesson === true; // 単元の面(T144): 単元へ戻る・題に番号を出さない・ショップへ行かない
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': lesson ? '単元へ戻る' : '一覧へ戻る' }, '←');
  back.addEventListener('click', () => {
    if (stage.id === CUSTOM_PREVIEW_ID) reenterLab(store); // 試しの面からは問題を作る実験室へ(T109)
    else if (lesson) returnToLesson(store, false);
    else if (stage.lab) gotoHome(store); // 実験室は来たホームのタブ(パズル・学ぶ)へ(T239)
    else gotoStageSelect(store);
  });
  const hintButton = h('button', { class: 'btn', type: 'button' }, 'ヒント');
  const explainButton = h('button', { class: 'btn', type: 'button', 'data-action': 'explain' }, '解説');
  const settingsButton = stage.lab ? h('button', { class: 'btn', type: 'button', 'data-action': 'lab-settings', 'aria-label': '設定' }, headerIcon('settings'), h('span', { class: 'header-label' }, ' 設定')) : null;
  const filesButton = stage.lab ? h('button', { class: 'btn', type: 'button', 'data-action': 'lab-files', 'aria-label': '回路' }, headerIcon('files'), h('span', { class: 'header-label' }, ' 回路')) : null;
  const examplesButton = stage.lab ? h('button', { class: 'btn', type: 'button', 'data-action': 'lab-examples', 'aria-label': '回路例' }, headerIcon('examples'), h('span', { class: 'header-label' }, ' 回路例')) : null;
  const answerButton = stage.blackBox ? h('button', { class: 'btn btn-primary answer-button', type: 'button', 'data-action': 'answer' }, '答える') : null;
  const measureCount = stage.blackBox ? h('span', { class: 'measure-count', 'aria-live': 'polite' }) : null;
  const calcButton = ownsGood(store.getState().save, 'calc')
    ? h('button', { class: 'btn calc-button', type: 'button', 'aria-label': '回路の電卓', title: '回路の電卓' }, headerIcon('calc'), h('span', { class: 'calc-button-label' }, ' 電卓'))
    : null; // 道具「回路の電卓」(T187)。狭い画面ではアイコンだけ
  const coins = lesson ? null : createCoinChip(store.getState().save.coins, () => gotoShop(store, stage.id));
  const nextStage = createNextStageButton(stage, store);
  const header = h(
    'header',
    { class: 'header' },
    back,
    h('h1', { class: 'header-title' }, ...headerTitle(stage), stage.practice ? practiceTag() : null),
    coins?.el,
    measureCount,
    hintButton,
    explainButton,
    calcButton,
    answerButton,
    examplesButton,
    filesButton,
    settingsButton,
    nextStage.el,
  );
  return { header, hintButton, explainButton, settingsButton, filesButton, examplesButton, answerButton, measureCount, calcButton, coins, nextStage };
}
