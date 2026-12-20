import type { Netlist, NodeId, SimResult } from '../sim/types';

// コンデンサの極板の電荷を ± の個数で見せるための計算。DOM には触れない。

/** 片方の極板に並べる ± の最大の個数(|Q| が最大のとき) */
export const CHARGE_MARKS = 5;
/** これ未満の段階(0〜CHARGE_MARKS)は電荷 0 とみなす */
const LEVEL_MIN = 0.05;
/** 1 個目の濃さの下限。小さい電荷でも向きが読めるようにする */
const FIRST_MIN_OPACITY = 0.4;

type Sim = Pick<SimResult, 'voltages'>;
interface Cap {
  a: NodeId;
  b: NodeId;
  farads: number;
}

/** ネットリストのコンデンサ(id → 節点と容量)。 */
export function capacitorsOf(netlist: Netlist): Map<string, Cap> {
  const out = new Map<string, Cap>();
  for (const e of netlist.elements) if (e.kind === 'capacitor') out.set(e.id, e);
  return out;
}

/** ステップ n の電荷 Q = C(Va − Vb) [C]。正なら a 側の極板が +。 */
export function chargeAt(cap: Cap, sim: Sim, n: number): number {
  return cap.farads * ((sim.voltages[cap.a]?.[n] ?? 0) - (sim.voltages[cap.b]?.[n] ?? 0));
}

/** 全ステップ・全コンデンサの |Q| の最大 [C](± の個数の基準)。どのコンデンサの電圧も 1e-6 V 未満なら 0。 */
export function chargeMax(caps: Iterable<Cap>, sim: Sim): number {
  let m = 0;
  for (const cap of caps) {
    const steps = Math.max(sim.voltages[cap.a]?.length ?? 0, sim.voltages[cap.b]?.length ?? 0);
    let q = 0;
    for (let n = 0; n < steps; n++) q = Math.max(q, Math.abs(chargeAt(cap, sim, n)));
    if (q >= cap.farads * 1e-6) m = Math.max(m, q);
  }
  return m;
}

/**
 * 電荷 q を、± の 1 個ずつの濃さ(0〜1。長さ CHARGE_MARKS)にする。0 を中心に |q| に比例し、端数は最後の 1 個の濃さで出す。
 * 電荷 0 なら全部 0。
 */
export function chargeMarks(q: number, qMax: number): number[] {
  const level = qMax > 0 ? Math.min(1, Math.abs(q) / qMax) * CHARGE_MARKS : 0;
  return Array.from({ length: CHARGE_MARKS }, (_, i) => {
    if (level < LEVEL_MIN) return 0;
    const o = Math.min(1, Math.max(0, level - i));
    return i === 0 ? Math.max(FIRST_MIN_OPACITY, o) : o;
  });
}
