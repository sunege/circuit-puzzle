// 部品が焼けたかの判定(T102。純粋)。見せるだけで、シミュレーションは変えない。
import type { Netlist, SimResult } from '../sim/types';

export type BurnKind = 'resistor' | 'speaker' | 'led' | 'transistor' | 'fet' | 'opamp' | 'multiplier' | 'delay';

export interface Burn {
  partId: string;
  kind: BurnKind;
  /** 窓の移動平均の最大(抵抗は W、ほかは A) */
  value: number;
  /** 超えた限度(同じ単位) */
  limit: number;
  /** どの量が超えたか(トランジスタのベース・コレクタの区別。表示用) */
  what: 'power' | 'current' | 'base' | 'collector' | 'output';
  /** 窓の移動平均が限度を初めて超えた時刻(s)。焼けた時刻(T134) */
  atS: number;
}

/** 限度のこの割合以上で「熱い」(T134)。 */
export const BURN_HOT_RATIO = 0.7;

/** 限度の手前まで来た部品(BURN_HOT_RATIO 以上・限度以下)。atS は限度 × BURN_HOT_RATIO を初めて超えた時刻。 */
export type Hot = Burn;

export const BURN_LIMITS = {
  resistorW: 1,
  ledA: 0.05,
  baseA: 0.05,
  collectorA: 0.5,
  fetA: 1,
  /** オペアンプの出力電流(T194)。スピーカーを直接つなぐと超える */
  opampOutA: 0.05,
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

/** 窓 n 点の移動平均が初めて threshold を超える添字(超えなければ −1)。始まる前は 0 とみなす。 */
export function firstOver(values: ArrayLike<number>, n: number, threshold: number): number {
  const len = values.length;
  if (len === 0) return -1;
  const w = Math.min(Math.max(1, n), len);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += values[i] as number;
    if (i >= w) sum -= values[i - w] as number;
    if (sum / w > threshold) return i;
  }
  return -1;
}

const abs = (a: ArrayLike<number> | undefined): number[] | null => (a ? Array.from(a, Math.abs) : null);

interface Quantity {
  partId: string;
  kind: BurnKind;
  what: Burn['what'];
  values: ArrayLike<number>;
  limit: number;
}

/**
 * 部品の焼けと熱さ(T102・T134)。部品ごとに、割合が最大の量を代表にする。
 * burned: 代表の割合が 1 を超えた部品。hot: 割合が BURN_HOT_RATIO 以上 1 以下の部品(焼けた部品は入れない)。
 */
export function partHeat(
  netlist: Netlist,
  sim: SimResult,
  dt: number,
  partOf: (elementId: string) => string,
  speakerIds: ReadonlySet<string> = new Set(),
): { burned: Burn[]; hot: Hot[] } {
  const n = Math.max(1, Math.round(BURN_LIMITS.windowS / dt));
  const quantities: Quantity[] = [];
  const add = (partId: string, kind: BurnKind, what: Burn['what'], values: ArrayLike<number> | null, limit: number): void => {
    if (values) quantities.push({ partId, kind, what, values, limit });
  };
  for (const el of netlist.elements) {
    const part = partOf(el.id);
    if (el.kind === 'resistor') {
      const va = sim.voltages[el.a];
      const vb = sim.voltages[el.b];
      if (!va || !vb || el.ohms <= 0) continue;
      const p = Array.from(va, (v, i) => ((v - (vb[i] as number)) ** 2) / el.ohms);
      add(part, speakerIds.has(part) ? 'speaker' : 'resistor', 'power', p, BURN_LIMITS.resistorW);
    } else if (el.kind === 'led') {
      add(part, 'led', 'current', abs(sim.currents[el.id]), BURN_LIMITS.ledA);
    } else if (el.kind === 'npn' || el.kind === 'pnp') {
      add(part, 'transistor', 'base', abs(sim.currents[`${el.id}:b`]), BURN_LIMITS.baseA);
      add(part, 'transistor', 'collector', abs(sim.currents[`${el.id}:c`]), BURN_LIMITS.collectorA);
    } else if (el.kind === 'opamp') {
      add(part, 'opamp', 'output', abs(sim.currents[`${el.id}:out`]), BURN_LIMITS.opampOutA);
    } else if (el.kind === 'multiplier') {
      add(part, 'multiplier', 'output', abs(sim.currents[`${el.id}:out`]), BURN_LIMITS.opampOutA);
    } else if (el.kind === 'delay') {
      add(part, 'delay', 'output', abs(sim.currents[`${el.id}:out`]), BURN_LIMITS.opampOutA);
    } else if (el.kind === 'nmos' || el.kind === 'pmos') {
      add(part, 'fet', 'current', abs(sim.currents[`${el.id}:d`]), BURN_LIMITS.fetA);
    }
  }
  const best = new Map<string, { q: Quantity; value: number; ratio: number }>();
  for (const q of quantities) {
    const value = maxMovingAverage(q.values, n);
    const ratio = value / q.limit;
    const prev = best.get(q.partId);
    if (!prev || ratio > prev.ratio) best.set(q.partId, { q, value, ratio });
  }
  const burned: Burn[] = [];
  const hot: Hot[] = [];
  const timeAt = (i: number): number => sim.times[i < 0 ? sim.times.length - 1 : i] as number;
  for (const { q, value } of best.values()) {
    const { partId, kind, what, limit } = q;
    if (value > limit) {
      burned.push({ partId, kind, what, value, limit, atS: timeAt(firstOver(q.values, n, limit)) });
    } else if (value >= limit * BURN_HOT_RATIO) {
      hot.push({ partId, kind, what, value, limit, atS: timeAt(firstOver(q.values, n, limit * BURN_HOT_RATIO)) });
    }
  }
  return { burned, hot };
}

/** 焼けた部品を返す(部品ごとに 1 件。ふつうは超えた割合の大きい量)。 */
export function burnedParts(netlist: Netlist, sim: SimResult, dt: number, partOf: (elementId: string) => string): Burn[] {
  return partHeat(netlist, sim, dt, partOf).burned;
}

/** 部品 id(可変抵抗の半分は `<id>:aw`・`<id>:wb`)。 */
export const partIdOf = (elementId: string): string => elementId.split(':')[0] as string;

const fmtA = (a: number): string => (a >= 1 ? `約 ${a.toFixed(1)} A` : `約 ${Math.round(a * 1000)} mA`);
export const KIND_NAME: Record<BurnKind, string> = { resistor: '抵抗', speaker: 'スピーカー', opamp: 'オペアンプ', multiplier: '乗算器', delay: '遅延', led: 'LED', transistor: 'トランジスタ', fet: 'FET' };

/** 手がかりの文(例: 「LED が焼けました(約 700 mA 流れています。50 mA までにしてください)」)。 */
export function burnText(b: Burn): string {
  const name = KIND_NAME[b.kind] + (b.kind === 'led' || b.kind === 'fet' ? ' ' : ''); // 英字のあとは空ける
  if (b.what === 'output') return `${name}の出力に ${fmtA(b.value).replace('約 ', '')} 流れて焼けました(限度 ${fmtA(b.limit).replace('約 ', '')})`;
  if (b.what === 'power') return `${name}が焼けました(約 ${b.value.toFixed(1)} W の熱が出ています。${b.limit} W までにしてください)`;
  const where = b.what === 'base' ? 'ベースに' : b.what === 'collector' ? 'コレクタに' : '';
  return `${name}が焼けました(${where}${fmtA(b.value)} 流れています。${fmtA(b.limit).replace('約 ', '')} までにしてください)`;
}
