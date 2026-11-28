// 故障の面(T104): 壊れた部品を新品に交換して直す。純粋なロジック。
import { CATALOG } from '../board/catalog';
import { terminalPositions } from '../board/model';
import type { BoardState, PlacedPart } from '../board/model';
import type { StageDef } from './types';

/** 故障の面か(盤を編集できない面)。 */
export function isFaultStage(stage: Pick<StageDef, 'fault'>): boolean {
  return stage.fault !== undefined;
}

/** 新品に交換できる部品か: 固定の 2 端子の部品(電池・信号源を除く)。 */
export function isRepairable(part: PlacedPart): boolean {
  return part.fixed === true && part.type !== 'battery' && part.type !== 'acSource' && terminalPositions(part).length === 2;
}

const repairableCache = new WeakMap<StageDef, ReadonlySet<string>>();

/** 故障の面で交換できる固定部品の id(故障の面でなければ空)。ステージごとにメモ化。 */
export function repairableIds(stage: StageDef): ReadonlySet<string> {
  let hit = repairableCache.get(stage);
  if (!hit) repairableCache.set(stage, (hit = new Set(stage.fault ? stage.fixedParts.filter((p) => isRepairable({ ...p, fixed: true })).map((p) => p.id) : [])));
  return hit;
}

/** その部品を交換済みか。 */
export function isRepaired(board: Pick<BoardState, 'repaired'>, partId: string): boolean {
  return board.repaired?.includes(partId) ?? false;
}

/** 部品を新品に交換した盤面(`repaired` に足す)。交換できない部品・交換済みなら同じ盤面。 */
export function repairPart(board: BoardState, partId: string): BoardState {
  const part = board.parts.find((p) => p.id === partId);
  if (!part || !isRepairable(part) || isRepaired(board, partId)) return board;
  return { ...board, repaired: [...(board.repaired ?? []), partId] };
}

/** validateStage から: `fault` と `reference.repaired` を確かめる。不正なら fail を呼ぶ。 */
export function checkFault(stage: StageDef, fail: (path: string, msg: string) => never): void {
  const repaired = stage.reference.repaired;
  const f = stage.fault;
  if (!f) {
    if (repaired !== undefined) fail('reference.repaired', 'は故障の面(fault がある面)でだけ書けます');
    return;
  }
  const part = stage.fixedParts.find((p) => p.id === f.partId);
  if (!part) fail('fault.partId', `の ${f.partId} は固定部品にありません`);
  if (terminalPositions(part).length !== 2) fail('fault.partId', `の ${f.partId} は 2 端子の部品ではありません`);
  if (!isRepairable(part)) fail('fault.partId', `の ${f.partId} は交換できない部品です(電池・信号源は故障にできません)`);
  if (f.mode === 'value') {
    if (f.value === undefined) fail('fault.value', 'は mode が value のとき必要です');
    const candidates = CATALOG[part.type].candidates ?? [];
    const v = f.value;
    if (!candidates.some((c) => Math.abs(c - v) <= 1e-9 * Math.max(Math.abs(c), Math.abs(v)))) fail('fault.value', `は ${CATALOG[part.type].label}の候補の値でなければなりません`);
    if (part.value !== undefined && Math.abs(part.value - v) <= 1e-9 * Math.abs(v)) fail('fault.value', 'が元の値と同じです');
  } else if (f.value !== undefined) {
    fail('fault.value', 'は mode が value のときだけ書けます');
  }
  for (const id of repaired ?? []) {
    const p = stage.fixedParts.find((q) => q.id === id);
    if (!p || !isRepairable(p)) fail('reference.repaired', `の ${id} は交換できる固定部品ではありません`);
  }
}
