import { stampConductance, stampCurrent } from './stamps';
import type { System } from './stamps';
import type { ElementSpec, SimResult } from './types';

/** カーブトレーサーが掃く電圧の山 [V] */
export const TRACER_VOLTS = 10;
/** トランジスタ(npn)の段の数 */
export const TRACER_STEPS = 5;
/** 段 1 つぶんのベース電流 [A](段 k は (k + 1) 倍) */
export const TRACER_STEP_AMPS = 10e-6;
/** B の端子と GND の間に並べる抵抗 [Ω](つながっていなくても電圧が決まるように) */
export const TRACER_STEP_SHUNT_OHMS = 1e8;

/** 区間の境目の判定の許容幅(丸め誤差で隣の区間に入らないように) */
const SEG_EPS = 1e-9;

export type TracerSpec = Extract<ElementSpec, { kind: 'tracer' }>;

/** I-V の線 1 本。baseAmps = その線のベース電流(2 端子は null)。v = + の電位、i = + から流れ出る電流 */
export interface IvCurve {
  baseAmps: number | null;
  v: Float64Array;
  i: Float64Array;
}

/** 時刻 t が入る段(npn)の番号 0〜4。最後の端(t = T)も 4 に入れる。two は 0 */
export function tracerStep(el: TracerSpec, t: number): number {
  if (el.mode === 'two') return 0;
  return Math.max(0, Math.min(TRACER_STEPS - 1, Math.floor((TRACER_STEPS * t) / el.durationS + SEG_EPS)));
}

/** 0 → 10 → 0 の三角(u = 0〜1 で、真ん中が山) */
const hill = (u: number): number => TRACER_VOLTS * (1 - Math.abs(2 * Math.min(1, Math.max(0, u)) - 1));

/** 時刻 t の起電力 e(t) [V]。two は 0 → +10 → 0 → −10 → 0 の 1 往復、npn は 5 つの山 */
export function tracerEmf(el: TracerSpec, t: number): number {
  const T = el.durationS;
  if (el.mode === 'two') {
    const u = Math.min(1, Math.max(0, t / T));
    // 0〜0.5 は正の山、0.5〜1 は負の山(山の高さは同じ)
    return u < 0.5 ? hill(2 * u) : -hill(2 * u - 1);
  }
  const k = tracerStep(el, t);
  return hill((TRACER_STEPS * t) / T - k);
}

/** 時刻 t のベース電流 I_B [A](GND → B へ流す)。two は 0 */
export function tracerBaseAmps(el: TracerSpec, t: number): number {
  return el.mode === 'two' ? 0 : (tracerStep(el, t) + 1) * TRACER_STEP_AMPS;
}

/** + のノートン等価(+–GND。起電力 e(t)・内部抵抗 ohms)と、B の電流源・100 MΩ */
export function stampTracer(sys: System, el: TracerSpec, t: number): void {
  stampConductance(sys, el.plus, 0, 1 / el.ohms);
  stampCurrent(sys, 0, el.plus, tracerEmf(el, t) / el.ohms);
  stampConductance(sys, el.step, 0, 1 / TRACER_STEP_SHUNT_OHMS);
  stampCurrent(sys, 0, el.step, tracerBaseAmps(el, t));
}

/** + から外へ流れ出る電流 [A](v = + の電位) */
export const tracerAmps = (el: TracerSpec, t: number, v: number): number => (tracerEmf(el, t) - v) / el.ohms;

/** 掃いた結果を I-V の線に切り分ける。two は 1 本(baseAmps: null)、npn は段ごとに 5 本 */
export function tracerCurves(sim: SimResult, spec: TracerSpec): IvCurve[] {
  const volts = sim.voltages[spec.plus];
  const amps = sim.currents[`${spec.id}:i`];
  const count = spec.mode === 'two' ? 1 : TRACER_STEPS;
  const groups: number[][] = Array.from({ length: count }, () => []);
  for (let n = 0; n < sim.times.length; n++) groups[tracerStep(spec, sim.times[n])].push(n);
  return groups.map((idx, k) => ({
    baseAmps: spec.mode === 'two' ? null : (k + 1) * TRACER_STEP_AMPS,
    v: Float64Array.from(idx, (n) => volts[n]),
    i: Float64Array.from(idx, (n) => amps[n]),
  }));
}
