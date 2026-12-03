// 見た目の品物(T185)を当てる。<html> の data-board-look・data-wire-look を付け外しし、looks.css が盤の SVG の中だけの変数を上書きする。
import { activeLook } from '../game/goods';
import type { SaveData } from '../game/progress';

export function applyLooks(el: HTMLElement, save: SaveData): void {
  const look = activeLook(save);
  setData(el, 'boardLook', look.board);
  setData(el, 'wireLook', look.wire);
}

function setData(el: HTMLElement, key: 'boardLook' | 'wireLook', value: string | undefined): void {
  if (value === undefined) delete el.dataset[key];
  else if (el.dataset[key] !== value) el.dataset[key] = value;
}
