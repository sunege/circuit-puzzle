// play 画面の盤の区画(盤の svg・右下の隅のボタンと警告・バナー・置き場所のヒント)を組む(play.ts の行数のため分けた)。
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { s } from '../board/svg';
import { createBoardBanner } from './boardBanner';
import { createGhost } from './ghostController';
import { createBoardToolButtons } from './playBoardTools';
import { SHORTCUTS } from './playKeys';
import { canScope } from '../puzzleView';

export function createBoardTop(stage: StageDef) {
  const svg = s('svg', { class: 'board-svg', role: 'img', 'aria-label': '回路のボード' });
  const fit = h('button', { class: 'btn board-fit', type: 'button', 'aria-label': '回路が収まる表示に合わせる', title: `回路に合わせる (${SHORTCUTS.fit})` }, '全体');
  const zoomOut = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '縮小', title: `縮小 (${SHORTCUTS.zoomOut})` }, '−');
  const zoomIn = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '拡大', title: `拡大 (${SHORTCUTS.zoomIn})` }, '＋');
  const toolButtons = createBoardToolButtons(stage.lab === true, stage.fault !== undefined, canScope(stage)); // 故障の面は「範囲」「消す」なし(T104)。オシロは T257
  // 広い画面だけに出す操作の一覧(T34)
  const helpButton = h('button', { class: 'btn board-help wide-only', type: 'button', 'aria-label': '操作の一覧' }, '? 操作');
  const tools = h('div', { class: stage.lab ? 'board-tools lab-tools' : 'board-tools' }, ...(toolButtons.probe ? [toolButtons.probe, h('span', { class: 'board-tools-break' })] : []), helpButton, zoomOut, zoomIn, fit, toolButtons.testerGroup, toolButtons.select, toolButtons.erase, toolButtons.paste);
  const shortWarning = h('div', { class: 'short-warning', role: 'alert', hidden: '' }, 'ショートしています');
  // 盤の上に重ねるのは右下の隅の警告とボタン・上端のバナー・選んだ部品のツールバー
  const corner = h('div', { class: 'board-corner' }, shortWarning, tools);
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
  return { svg, fit, zoomOut, zoomIn, toolButtons, helpButton, tools, corner, banner, ghost, board, setWarning };
}
