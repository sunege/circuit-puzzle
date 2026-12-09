import { CATALOG } from '../board/catalog';
import { placementConflict, wireBlocked } from '../board/layout';
import { terminalPositions } from '../board/model';
import type { GridPoint } from '../board/model';
import type { StageDef } from './types';

// 固定の配線と置き場所の印の検証(T74)。validate.ts が長くならないように分けた。

type Fail = (path: string, msg: string) => never;

const pointKey = (p: GridPoint): string => `${p.x},${p.y}`;
const pairKey = (a: GridPoint, b: GridPoint): string => {
  const x = pointKey(a);
  const y = pointKey(b);
  return x < y ? `${x}|${y}` : `${y}|${x}`;
};

/** `fixedWires` と `slots` の整合を調べる。問題があれば fail で止める。 */
export function checkFixtures(stage: StageDef, fail: Fail): void {
  const { cols, rows } = stage.board;
  const inside = (p: GridPoint): boolean => p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;
  const fixedWires = stage.fixedWires ?? [];

  const refPairs = new Set(stage.reference.wires.map((w) => pairKey(w.from, w.to)));
  const ids = new Set<string>();
  const pairs = new Set<string>();
  const base = { parts: stage.fixedParts, wires: [] };
  for (const w of fixedWires) {
    if (!/^fw\d+$/.test(w.id)) fail('fixedWires', `の id ${w.id} は fw1, fw2, … の形でなければなりません`);
    if (w.fixed !== true) fail('fixedWires', `の ${w.id} に fixed: true がありません`);
    if (ids.has(w.id)) fail('fixedWires', `の id ${w.id} が重複しています`);
    ids.add(w.id);
    if (!inside(w.from) || !inside(w.to)) fail('fixedWires', `の ${w.id} がボードの外にはみ出しています`);
    if (w.from.x === w.to.x && w.from.y === w.to.y) fail('fixedWires', `の ${w.id} の長さが 0 です`);
    if (w.from.x !== w.to.x && w.from.y !== w.to.y) fail('fixedWires', `の ${w.id} は縦か横の線でなければなりません`);
    const k = pairKey(w.from, w.to);
    if (pairs.has(k)) fail('fixedWires', `の ${w.id} が同じ 2 点を結ぶ別の固定の配線と重なっています`);
    pairs.add(k);
    if (wireBlocked(base, w.from, w.to)) fail('fixedWires', `の ${w.id} が部品の本体を通っています`);
    if (refPairs.has(k)) fail('fixedWires', `の ${w.id} が reference.wires と同じ 2 点を結んでいます`);
  }

  const withWires = { parts: stage.fixedParts, wires: fixedWires };
  (stage.slots ?? []).forEach((slot, i) => {
    const path = `slots[${i}]`;
    // 自作の問題(T108)は実験室と同じく信号源も置ける
    if (!CATALOG[slot.type].placeable && !(stage.custom && slot.type === 'acSource')) fail(path, `の ${slot.type} は置ける種類ではありません`);
    if (terminalPositions(slot).some((t) => !inside(t))) fail(path, 'がボードの外にはみ出しています');
    if (placementConflict(withWires, slot, undefined, stage.ground.y)) fail(path, 'が固定部品・固定の配線・GND レールと重なっています');
  });
}
