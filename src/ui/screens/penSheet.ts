// お絵かきペンの設定シート(T297・T298): 方眼の点をタップして絵を描く・見本・周。開いている間の変更は履歴に 1 件にまとめる。
import { addPenPoint, DEFAULT_PEN_PARAMS, PEN_LOOPS, PEN_MAX_POINTS, PEN_PRESETS, samePen, setPartPen, undoPenPoint } from '../../board/pen';
import type { PenParams } from '../../board/pen';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { pushBoard, replaceBoard } from '../state';
import type { AppStore } from '../state';
import { choiceRow } from './labMode';
import { createPenGrid } from './penGrid';

export function openPenSheet(host: HTMLElement, store: AppStore, partId: string): Sheet | null {
  const part = store.getState().play?.history.present.parts.find((p) => p.id === partId);
  if (!part || part.type !== 'pen') return null;
  let cur: PenParams = part.pen ?? DEFAULT_PEN_PARAMS;
  let pushed = false;
  const apply = (patch: Partial<PenParams>): void => {
    cur = { ...cur, ...patch };
    refresh();
    const board = store.getState().play?.history.present;
    if (!board) return;
    const edited = setPartPen(board, partId, cur);
    if (edited === board) return;
    if (pushed) replaceBoard(store, edited);
    else pushBoard(store, edited);
    pushed = true;
  };

  const grid = createPenGrid((p) => {
    const points = addPenPoint(cur.points, p);
    if (points !== cur.points) apply({ points });
  });
  const count = h('span', { class: 'pen-count' });
  const limit = h('span', { class: 'lab-note' }, `${PEN_MAX_POINTS} 点まで`);
  const undo = h('button', { class: 'btn', type: 'button' }, '1 つ戻す');
  const clear = h('button', { class: 'btn', type: 'button' }, '全部消す');
  undo.addEventListener('click', () => apply({ points: undoPenPoint(cur.points) }));
  clear.addEventListener('click', () => apply({ points: [] }));
  const presets = PEN_PRESETS.map((pr) => {
    const b = h('button', { class: 'lab-chip', type: 'button' }, pr.name);
    b.addEventListener('click', () => apply({ points: pr.points.map(([x, y]): [number, number] => [x, y]) }));
    return { b, pr };
  });
  function refresh(): void {
    grid.draw(cur.points);
    const n = cur.points.length;
    count.textContent = `${n} / ${PEN_MAX_POINTS} 点`;
    limit.hidden = n < PEN_MAX_POINTS;
    undo.toggleAttribute('disabled', n === 0);
    for (const { b, pr } of presets) b.setAttribute('aria-pressed', String(samePen({ points: pr.points, loops: cur.loops }, cur)));
  }
  const body = h(
    'div',
    { class: 'lab-source' },
    grid.svg,
    h('div', { class: 'pen-tools' }, count, undo, clear),
    limit,
    h('div', { class: 'lab-row' }, h('span', { class: 'lab-row-title' }, '見本'), h('div', { class: 'lab-chips' }, ...presets.map((x) => x.b))),
    choiceRow('周', PEN_LOOPS.map((n) => ({ value: n, label: `${n} 周` })), (n) => cur.loops === n, (loops) => apply({ loops })),
    h('p', { class: 'lab-note' }, '周を増やすと速く描く'),
  );
  refresh();
  return openSheet(host, { title: 'お絵かきペン', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
