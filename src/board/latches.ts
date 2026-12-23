import type { ElementSpec, NodeId } from '../sim/types';
import type { PartType } from './model';

/**
 * ラッチの集積回路(T382)。形はトランスと同じ: 入力 2 本が左、Q が右上・Q̄(qb)が右下。電源は内蔵。
 * シミュレータには新しい素子を足さず、ネットリストで NAND と NOT に展開する。
 */
export type LatchPartType = 'srLatch' | 'dLatch' | 'dFlipFlop';

export function isLatchType(type: PartType): type is LatchPartType {
  return type === 'srLatch' || type === 'dLatch' || type === 'dFlipFlop';
}

const nand = (id: string, a: NodeId, b: NodeId, out: NodeId): ElementSpec => ({ kind: 'gate', id, op: 'nand', inputs: [a, b], out });

/** たすき掛けの NAND 2 個。qb を先に置くので、入力が 1・1 のまま電源が入ると Q = 0 から始まる。 */
const srElements = (id: string, s: NodeId, r: NodeId, q: NodeId, qb: NodeId): ElementSpec[] => [nand(`${id}:qb`, r, q, qb), nand(`${id}:q`, s, qb, q)];

/** g が 1 の間は d を通し、0 の間は覚える(NAND 4 個)。 */
const dElements = (id: string, d: NodeId, g: NodeId, q: NodeId, qb: NodeId, inner: () => NodeId): ElementSpec[] => {
  const s = inner();
  const r = inner();
  return [nand(`${id}:s`, d, g, s), nand(`${id}:r`, s, g, r), ...srElements(id, s, r, q, qb)];
};

/**
 * 部品をゲートに展開する。node は端子の節点、inner は部品の中だけの新しい節点。
 * 出力のゲートの id はどの種類も `<部品 id>:q`・`<部品 id>:qb`(電流の記録は `<部品 id>:q:out`・`<部品 id>:qb:out`)。
 */
export function latchElements(type: LatchPartType, id: string, node: (name: string) => NodeId, inner: () => NodeId): ElementSpec[] {
  const q = node('q');
  const qb = node('qb');
  if (type === 'srLatch') return srElements(id, node('sb'), node('rb'), q, qb);
  if (type === 'dLatch') return dElements(id, node('d'), node('g'), q, qb, inner);
  // CK が 1 → 0 になる瞬間の D を覚える(前の段は CK が 1 の間、後ろの段は 0 の間に開く)
  const ck = node('ck');
  const nck = inner();
  const m = inner();
  const mb = inner();
  return [
    { kind: 'gate', id: `${id}:n`, op: 'not', inputs: [ck], out: nck },
    ...dElements(`${id}:m`, node('d'), ck, m, mb, inner),
    ...dElements(id, m, nck, q, qb, inner),
  ];
}
