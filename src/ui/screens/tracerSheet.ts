// カーブトレーサーの設定シート(T292): 測るものと直列の抵抗。開いている間の変更は履歴に 1 件にまとめる。
import { DEFAULT_TRACER_PARAMS, TRACER_MODES, TRACER_MODE_LABELS, TRACER_OHMS, setPartTracer } from '../../board/tracer';
import type { TracerParams } from '../../board/tracer';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { pushBoard, replaceBoard } from '../state';
import type { AppStore } from '../state';
import { choiceRow } from './labMode';

const OHMS_LABELS: Record<TracerParams['ohms'], string> = { 1000: '1 kΩ', 100: '100 Ω' };

export function openTracerSheet(host: HTMLElement, store: AppStore, partId: string): Sheet | null {
  const part = store.getState().play?.history.present.parts.find((p) => p.id === partId);
  if (!part || part.type !== 'tracer') return null;
  let cur: TracerParams = { ...DEFAULT_TRACER_PARAMS, ...part.tracer };
  let pushed = false;
  const apply = (patch: Partial<TracerParams>): void => {
    cur = { ...cur, ...patch };
    const board = store.getState().play?.history.present;
    if (!board) return;
    const edited = setPartTracer(board, partId, cur);
    if (edited === board) return;
    if (pushed) replaceBoard(store, edited);
    else pushBoard(store, edited);
    pushed = true;
  };
  const body = h(
    'div',
    { class: 'lab-source' },
    choiceRow('測るもの', TRACER_MODES.map((m) => ({ value: m, label: TRACER_MODE_LABELS[m] })), (m) => cur.mode === m, (mode) => apply({ mode })),
    choiceRow('直列の抵抗', TRACER_OHMS.map((o) => ({ value: o, label: OHMS_LABELS[o] })), (o) => cur.ohms === o, (ohms) => apply({ ohms })),
    h('p', { class: 'lab-note' }, '100 Ω は大きな電流(〜100 mA)まで測れます。LED は焼けることがあります。'),
  );
  return openSheet(host, { title: 'カーブトレーサー', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
