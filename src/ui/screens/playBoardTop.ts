// play 画面の盤の区画(盤の svg・下端の履歴と道具のボタン・警告・バナー・置き場所のヒント)を組む(play.ts の行数のため分けた)。
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { s } from '../board/svg';
import { toolButton } from '../toolIcons';
import { createBoardBanner } from './boardBanner';
import { createGhost } from './ghostController';
import { createBoardToolButtons } from './playBoardTools';
import { createHistoryButtons } from './playHistory';
import { SHORTCUTS } from './playKeys';
import { canScope } from '../puzzleView';

export function createBoardTop(stage: StageDef) {
  const svg = s('svg', { class: 'board-svg', role: 'img', 'aria-label': '回路のボード' });
  const fit = toolButton('board-fit', 'view', 'fit', '全体', { 'aria-label': '回路が収まる表示に合わせる', title: `回路に合わせる (${SHORTCUTS.fit})` });
  const zoomOut = toolButton('board-zoom-out', 'view', 'zoom-out', '縮小', { 'aria-label': '縮小', title: `縮小 (${SHORTCUTS.zoomOut})` });
  const zoomIn = toolButton('board-zoom-in', 'view', 'zoom-in', '拡大', { 'aria-label': '拡大', title: `拡大 (${SHORTCUTS.zoomIn})` });
  const toolButtons = createBoardToolButtons(stage.lab === true, stage.fault !== undefined, canScope(stage)); // 故障の面は「範囲」「消す」なし(T104)。オシロは T257
  // 広い画面だけに出す操作の一覧(T34)
  const helpButton = toolButton('board-help wide-only', 'view', 'help', '操作', { 'aria-label': '操作の一覧' });
  const viewGroup = h('span', { class: 'tool-group view-group' }, zoomOut, zoomIn, fit);
  const { group: historyGroup, ...historyButtons } = createHistoryButtons(stage.fault !== undefined);
  // 道具の行: 表示・測定・履歴・編集の順。再生の行に変わる間は、履歴を下端の行の左へ移して押せるままにする(playbackController)
  const tools = h('div', { class: 'board-tools' }, helpButton, viewGroup, toolButtons.testerGroup, h('span', { class: 'history-edit' }, historyGroup, toolButtons.editGroup));
  // 下端の行: (実験室は)＋ 測定点・道具
  const bar = h('div', { class: 'board-bar' }, ...(toolButtons.probe ? [toolButtons.probe] : []), tools);
  const shortWarning = h('div', { class: 'short-warning', role: 'alert', hidden: '' }, 'ショートしています');
  // 盤の上に重ねるのは下端の警告とボタン・上端のバナー・選んだ部品のツールバー
  const corner = h('div', { class: 'board-corner' }, shortWarning, bar);
  // 知らせと案内は目標文を置き換えず、盤の上端中央に重ねる
  const banner = createBoardBanner();
  const ghost = createGhost(stage, svg); // 置き場所のヒント(T64)
  const board = h('div', { class: 'board-area' }, svg, banner.el, ghost.el, corner);
  /** ショート・火花の警告(null で消す)。 */
  const setWarning = (warning: string | null): void => {
    if (warning === null) shortWarning.hidden = true;
    else if (shortWarning.hidden || shortWarning.textContent !== warning) {
      shortWarning.textContent = warning;
      shortWarning.hidden = false; // 表示し直すたびに揺れが最初から始まる
    }
  };
  return { svg, fit, zoomOut, zoomIn, historyGroup, ...historyButtons, toolButtons, helpButton, tools, corner, banner, ghost, board, setWarning };
}
