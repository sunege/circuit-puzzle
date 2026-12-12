// お絵かきペンの設定シート(T297): いまは「周」のチップだけ。絵を描くシートは T298 で置き換える。開いている間の変更は履歴に 1 件にまとめる。
import { DEFAULT_PEN_PARAMS, PEN_LOOPS, setPartPen } from '../../board/pen';
import type { PenParams } from '../../board/pen';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { pushBoard, replaceBoard } from '../state';
import type { AppStore } from '../state';
import { choiceRow } from './labMode';

export function openPenSheet(host: HTMLElement, store: AppStore, partId: string): Sheet | null {
  const part = store.getState().play?.history.present.parts.find((p) => p.id === partId);
  if (!part || part.type !== 'pen') return null;
  let cur: PenParams = part.pen ?? DEFAULT_PEN_PARAMS;
  let pushed = false;
  const apply = (patch: Partial<PenParams>): void => {
    cur = { ...cur, ...patch };
    const board = store.getState().play?.history.present;
    if (!board) return;
    const edited = setPartPen(board, partId, cur);
    if (edited === board) return;
    if (pushed) replaceBoard(store, edited);
    else pushBoard(store, edited);
    pushed = true;
  };
  const body = h(
    'div',
    { class: 'lab-source' },
    choiceRow('周', PEN_LOOPS.map((n) => ({ value: n, label: `${n} 周` })), (n) => cur.loops === n, (loops) => apply({ loops })),
    h('p', { class: 'lab-note' }, '観測時間の間に絵を何周なぞるか。絵を描く画面は、あとで入ります。'),
  );
  return openSheet(host, { title: 'お絵かきペン', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
