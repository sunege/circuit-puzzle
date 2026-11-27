import type { BoardState } from '../board/model';
import { partSwitchEvents } from '../board/netlist';
import { isTimingLocked } from '../stages/types';
import type { StageDef } from '../stages/types';

export interface SwitchMark {
  t: number;
  label: string;
}

/**
 * グラフに縦線を引くスイッチの時刻。時刻が決まっている面は stage.switchEvents から、
 * 決められる面(T70)は board のスイッチ・切替スイッチの timing から作る(t = 0 の最初の状態は線にしない)。
 * 部品が 2 つ以上ならラベルは S1・S2…(board.parts の並び順)で区別する。
 */
export function switchMarks(stage: StageDef, board?: BoardState): SwitchMark[] {
  const marks: SwitchMark[] = [];
  if (!isTimingLocked(stage)) {
    const parts = (board?.parts ?? []).filter((p) => p.type === 'switch' || p.type === 'spdt');
    parts.forEach((part, i) => {
      const name = parts.length > 1 ? `S${i + 1}` : part.type === 'switch' ? 'スイッチ' : '切替';
      for (const e of partSwitchEvents(part, {})) {
        if (e.t <= 0) continue;
        const what = 'closed' in e ? (e.closed ? '閉' : '開') : e.to === 'b' ? '→ 下' : '→ 上';
        marks.push({ t: e.t, label: `${name} ${what}` });
      }
    });
    return marks.sort((a, b) => a.t - b.t);
  }
  for (const e of stage.switchEvents?.switch ?? []) marks.push({ t: e.t, label: e.closed ? 'スイッチ ON' : 'スイッチ OFF' });
  for (const e of stage.switchEvents?.spdt ?? []) marks.push({ t: e.t, label: '切替' });
  return marks.sort((a, b) => a.t - b.t);
}
