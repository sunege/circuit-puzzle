// 実験室の信号源の設定シート(T89): 盤の信号源の params を変える。開いている間の変更は履歴に 1 件にまとめる。
import { setPartParams } from '../../board/model';
import { LAB_DEFAULT_SOURCE } from '../../stages/lab';
import type { Sheet } from '../sheet';
import { pushBoard, replaceBoard } from '../state';
import type { AppStore } from '../state';
import { openLabSource } from './labMode';

export function openSourceSheet(host: HTMLElement, store: AppStore, partId: string): Sheet | null {
  const part = store.getState().play?.history.present.parts.find((p) => p.id === partId);
  if (!part || part.type !== 'acSource') return null;
  let pushed = false;
  return openLabSource(host, part.params ?? LAB_DEFAULT_SOURCE, (next) => {
    const board = store.getState().play?.history.present;
    if (!board) return;
    const edited = setPartParams(board, partId, next);
    if (edited === board) return;
    if (pushed) replaceBoard(store, edited);
    else pushBoard(store, edited);
    pushed = true;
  });
}
