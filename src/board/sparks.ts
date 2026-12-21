import { isBoxId } from './blackBox';
import type { BoardState, PartType, PlacedPart } from './model';
import { PART_LEADS } from './partLeads';
import { rotateOffset, terminalPositions } from './shape';
import { SPARK_VOLTS } from '../sim/stepper';
import type { NodeId, SimResult } from '../sim/types';

// 火花(節点の電圧が 1000 V を超えた)が、いつ・どの部品のすき間でとぶかを決める純粋な部分。

export interface SparkGap {
  partId: string;
  /** すき間の両端(マス単位。部品の向き・位置を反映) */
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** とび始める時刻 [s](昇順) */
  times: number[];
}

const CONTACTS: readonly PartType[] = ['switch', 'spdt'];
const SEMICONDUCTORS: readonly PartType[] = ['nmos', 'pmos', 'npn', 'pnp', 'diode', 'led', 'zener'];
const WINDINGS: readonly PartType[] = ['inductor', 'transformer'];

/** とびやすい順(小さいほど先)。開いた接点 → 半導体 → そのほか → 電圧を出している側のコイル */
function rank(type: PartType): number {
  if (CONTACTS.includes(type)) return 0;
  if (SEMICONDUCTORS.includes(type)) return 1;
  return WINDINGS.includes(type) ? 3 : 2;
}

interface Gap {
  part: PlacedPart;
  a: { name: string; node: NodeId };
  b: { name: string; node: NodeId };
}

/** 端子の線が本体に入る点(= すき間の端)。 */
function leadEnd(part: PlacedPart, name: string): { x: number; y: number } {
  const lead = PART_LEADS[part.type][name];
  const [px, py] = lead[lead.length - 1];
  const [dx, dy] = rotateOffset(px / 40, py / 40, part.rot);
  return { x: part.x + dx, y: part.y + dy };
}

function gapsOf(board: BoardState, pointNodes: Readonly<Record<string, NodeId>>): Gap[] {
  const out: Gap[] = [];
  for (const part of board.parts) {
    if (isBoxId(part.id)) continue; // ブラックボックスの中は見せない(T106)
    const ends = terminalPositions(part).flatMap((p) => {
      const node = pointNodes[`${p.x},${p.y}`];
      return node === undefined ? [] : [{ name: p.name, node }];
    });
    ends.forEach((a, i) => ends.slice(i + 1).forEach((b) => a.node !== b.node && out.push({ part, a, b })));
  }
  return out.sort((p, q) => rank(p.part.type) - rank(q.part.type)); // 安定な並べ替え(同じ順位は盤の並び)
}

/** いちばん高い節点の電圧の半分以上がかかっているすき間のうち、とびやすい順位で先・電圧が大きいもの。なければ電圧が最大のもの。 */
function pick(gaps: readonly Gap[], sim: SimResult, n: number, peak: number): Gap | null {
  let best: Gap | null = null;
  let bestV = 0;
  let widest: Gap | null = null;
  let widestV = 0;
  for (const g of gaps) {
    const v = Math.abs(sim.voltages[g.a.node][n] - sim.voltages[g.b.node][n]);
    if (v > widestV) [widest, widestV] = [g, v];
    if (v < peak / 2) continue;
    if (best && rank(g.part.type) > rank(best.part.type)) continue;
    if (v > bestV) [best, bestV] = [g, v];
  }
  return best ?? widest;
}

/**
 * 火花のとぶすき間と時刻。盤は固定部品込み(`withStageFixtures`)。
 * どこかの節点が 1000 V を超え始めたステップごとに 1 か所(超え続けている間は 1 回)。
 */
export function sparkGaps(board: BoardState, sim: SimResult, pointNodes: Readonly<Record<string, NodeId>>): SparkGap[] {
  if (!sim.spark) return [];
  const gaps = gapsOf(board, pointNodes);
  const found = new Map<string, SparkGap>();
  let over = false;
  for (let n = 0; n < sim.times.length; n++) {
    let peak = 0;
    for (const v of sim.voltages) peak = Math.max(peak, Math.abs(v[n]));
    const was = over;
    over = peak > SPARK_VOLTS;
    if (!over || was) continue;
    const g = pick(gaps, sim, n, peak);
    if (!g) continue;
    const key = `${g.part.id}:${g.a.name}:${g.b.name}`;
    const hit = found.get(key);
    if (hit) hit.times.push(sim.times[n]);
    else found.set(key, { partId: g.part.id, from: leadEnd(g.part, g.a.name), to: leadEnd(g.part, g.b.name), times: [sim.times[n]] });
  }
  return [...found.values()];
}
