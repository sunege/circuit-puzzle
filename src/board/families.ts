import type { PartType } from './model';

/**
 * 部品のまとまり(T120): トレイの 1 つのボタンにまとめ、置いたあとに種類だけを替えられる組。
 * 同じまとまりの種類は端子の位置と本体の形が同じ(種類を替えても位置・向き・配線はそのまま)。'gate' は NOT だけ端子の数が違う(本体は同じ)。
 */
export type PartFamily = 'transistor' | 'gate' | 'latch';

export const PART_FAMILIES: Record<PartFamily, readonly PartType[]> = {
  transistor: ['npn', 'pnp', 'nmos', 'pmos'],
  gate: ['gateAnd', 'gateOr', 'gateNot', 'gateNand', 'gateNor', 'gateXor'],
  latch: ['srLatch', 'dLatch', 'dFlipFlop'], // T382
};

/** まとまりのボタンの名前。 */
export const PART_FAMILY_LABELS: Record<PartFamily, string> = {
  transistor: 'トランジスタ',
  gate: '論理ゲート',
  latch: 'ラッチ',
};

/** 仲間の種類の短い名前(種類のチップに出す)。カード・ショップは `CATALOG[type].label` のまま。 */
export const FAMILY_MEMBER_LABELS: Partial<Record<PartType, string>> = {
  npn: 'NPN',
  pnp: 'PNP',
  nmos: 'FET(N)',
  pmos: 'FET(P)',
  gateAnd: 'AND',
  gateOr: 'OR',
  gateNot: 'NOT',
  gateNand: 'NAND',
  gateNor: 'NOR',
  gateXor: 'XOR',
  srLatch: 'SR',
  dLatch: 'D',
  dFlipFlop: 'D-FF',
};

const FAMILY_KEYS = Object.keys(PART_FAMILIES) as PartFamily[];

/** その種類が属するまとまり。なければ null。 */
export function familyOf(type: PartType): PartFamily | null {
  return FAMILY_KEYS.find((f) => PART_FAMILIES[f].includes(type)) ?? null;
}
