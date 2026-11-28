// 部品が焼けたかの判定(T102。純粋)。見せるだけで、シミュレーションは変えない。
import type { Netlist, SimResult } from '../sim/types';

export type BurnKind = 'resistor' | 'led' | 'transistor' | 'fet';

export interface Burn {
  partId: string;
  kind: BurnKind;
  /** 窓の移動平均の最大(抵抗は W、ほかは A) */
  value: number;
  /** 超えた限度(同じ単位) */
  limit: number;
  /** どの量が超えたか(トランジスタのベース・コレクタの区別。表示用) */
  what: 'power' | 'current' | 'base' | 'collector';
}

export const BURN_LIMITS = {
  resistorW: 1,
  ledA: 0.05,
  baseA: 0.05,
  collectorA: 0.5,
  fetA: 1,
  /** 移動平均の窓(秒)。観測時間が短ければ全体 */
  windowS: 0.1,
} as const;

/** 窓 n 点の移動平均の最大(点が n 未満なら全体の平均)。 */
export function maxMovingAverage(values: ArrayLike<number>, n: number): number {
  const len = values.length;
  if (len === 0) return 0;
  const w = Math.min(Math.max(1, n), len);
  let sum = 0;
  for (let i = 0; i < w; i++) sum += values[i] as number;
  let best = sum;
  for (let i = w; i < len; i++) {
    sum += (values[i] as number) - (values[i - w] as number);
    if (sum > best) best = sum;
  }
  return best / w;
}

const abs = (a: ArrayLike<number> | undefined): number[] | null => (a ? Array.from(a, Math.abs) : null);

/** 焼けた部品を返す(部品ごとに 1 件。ふつうは超えた割合の大きい量)。 */
export function burnedParts(netlist: Netlist, sim: SimResult, dt: number, partOf: (elementId: string) => string): Burn[] {
  const n = Math.max(1, Math.round(BURN_LIMITS.windowS / dt));
  const found = new Map<string, Burn & { ratio: number }>();
  const note = (partId: string, kind: BurnKind, what: Burn['what'], value: number, limit: number): void => {
    if (!(value > limit)) return;
    const ratio = value / limit;
    const prev = found.get(partId);
    if (!prev || ratio > prev.ratio) found.set(partId, { partId, kind, what, value, limit, ratio });
  };
  for (const el of netlist.elements) {
    const part = partOf(el.id);
    if (el.kind === 'resistor') {
      const va = sim.voltages[el.a];
      const vb = sim.voltages[el.b];
      if (!va || !vb || el.ohms <= 0) continue;
      const p = Array.from(va, (v, i) => ((v - (vb[i] as number)) ** 2) / el.ohms);
      note(part, 'resistor', 'power', maxMovingAverage(p, n), BURN_LIMITS.resistorW);
    } else if (el.kind === 'led') {
      const i = abs(sim.currents[el.id]);
      if (i) note(part, 'led', 'current', maxMovingAverage(i, n), BURN_LIMITS.ledA);
    } else if (el.kind === 'npn' || el.kind === 'pnp') {
      const b = abs(sim.currents[`${el.id}:b`]);
      const c = abs(sim.currents[`${el.id}:c`]);
      if (b) note(part, 'transistor', 'base', maxMovingAverage(b, n), BURN_LIMITS.baseA);
      if (c) note(part, 'transistor', 'collector', maxMovingAverage(c, n), BURN_LIMITS.collectorA);
    } else if (el.kind === 'nmos' || el.kind === 'pmos') {
      const d = abs(sim.currents[`${el.id}:d`]);
      if (d) note(part, 'fet', 'current', maxMovingAverage(d, n), BURN_LIMITS.fetA);
    }
  }
  return [...found.values()].map(({ ratio: _r, ...b }) => b);
}

/** 部品 id(可変抵抗の半分は `<id>:aw`・`<id>:wb`)。 */
export const partIdOf = (elementId: string): string => elementId.split(':')[0] as string;

const fmtA = (a: number): string => (a >= 1 ? `約 ${a.toFixed(1)} A` : `約 ${Math.round(a * 1000)} mA`);
const KIND_NAME: Record<BurnKind, string> = { resistor: '抵抗', led: 'LED', transistor: 'トランジスタ', fet: 'FET' };

/** 手がかりの文(例: 「LED が焼けました(約 700 mA 流れています。50 mA までにしてください)」)。 */
export function burnText(b: Burn): string {
  const name = KIND_NAME[b.kind] + (b.kind === 'led' || b.kind === 'fet' ? ' ' : ''); // 英字のあとは空ける
  if (b.what === 'power') return `${name}が焼けました(約 ${b.value.toFixed(1)} W の熱が出ています。${b.limit} W までにしてください)`;
  const where = b.what === 'base' ? 'ベースに' : b.what === 'collector' ? 'コレクタに' : '';
  return `${name}が焼けました(${where}${fmtA(b.value)} 流れています。${fmtA(b.limit).replace('約 ', '')} までにしてください)`;
}
