// 実験室の信号源の設定シート(T89。鍵盤・カーブトレーサーはそれぞれのシートに渡す): 盤の信号源の params を変える。開いている間の変更は履歴に 1 件にまとめる。
import { setPartParams } from '../../board/model';
import { LAB_DEFAULT_SOURCE, labCoarseNote, labStageDt } from '../../stages/lab';
import type { StageDef } from '../../stages/types';
import type { Sheet } from '../sheet';
import { pushBoard, replaceBoard } from '../state';
import type { AppStore } from '../state';
import { windowNote } from '../sourceModel';
import { openKeyboardSheet } from './keyboardSheet';
import { openLabSource } from './labSourceSheet';
import { openPenSheet } from './penSheet';
import { openTracerSheet } from './tracerSheet';

export function openSourceSheet(host: HTMLElement, store: AppStore, stage: StageDef, partId: string): Sheet | null {
  const part = store.getState().play?.history.present.parts.find((p) => p.id === partId);
  if (part?.type === 'keyboard') return openKeyboardSheet(host, store, partId); // 鍵盤(T283)
  if (part?.type === 'tracer') return openTracerSheet(host, store, partId); // カーブトレーサー(T292)
  if (part?.type === 'pen') return openPenSheet(host, store, partId); // お絵かきペン(T297)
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
  }, (params) => {
    // 刻みは盤全体で決まる。その刻みで、この信号源の波が粗くならないかを見る
    const board = store.getState().play?.history.present;
    const coarse = board !== undefined && labCoarseNote(stage.durationS, { parts: [{ ...part, params }], wires: [] }, labStageDt(stage, board)) !== null;
    return windowNote(params, stage.durationS, coarse);
  });
}
