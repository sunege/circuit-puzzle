// ホームの作業机(T186、純粋)。机に並べる飾りと、数の文を決める。
import { GOODS, KIT_SYNTH_ID } from '../game/economy';
import type { GoodDef } from '../game/economy';
import { ownsGood } from '../game/goods';
import { KIT_SAMPLES, kitKey } from '../stages/kitSamples';
import { currentLab } from '../game/labExamples';
import type { SaveData } from '../game/progress';

/** 飾りの品物(GOODS の順)。 */
export const DESK_GOODS: readonly GoodDef[] = GOODS.filter((g) => g.kind === 'desk');

export interface DeskView {
  /** 机に並べる飾り(買った順でなく GOODS の順。全開放では全部)。 */
  items: GoodDef[];
  /** 「飾り 3 / 8」。 */
  countText: string;
}

export function deskItems(save: SaveData): DeskView {
  const items = DESK_GOODS.filter((g) => ownsGood(save, g.id));
  return { items, countText: `飾り ${items.length} / ${DESK_GOODS.length}` };
}

/** 机のシンセサイザー(飾りではなくキットの入口)を出すか。キットを買っているか、全開放のとき。 */
export function deskHasSynth(save: SaveData): boolean {
  return ownsGood(save, KIT_SYNTH_ID);
}

/** 押したときの行き先。実験室の盤に鍵盤があればそのまま `lab` へ、なければ回路例「シンセのキット」の先頭を `open` で開く。 */
export type SynthEntry = { kind: 'lab' } | { kind: 'open'; key: string };

export function synthEntry(save: SaveData): SynthEntry {
  if (currentLab(save).board.parts.some((p) => p.type === 'keyboard')) return { kind: 'lab' };
  return { kind: 'open', key: kitKey(KIT_SAMPLES[0].title) };
}
