import { createStepper } from './stepper';
import type { Netlist, SimOptions, SimResult } from './types';

const DEFAULT_DT = 1e-3;

/** 全ステップを一度に計算して配列で返す。計算の本体は `createStepper`(stepper.ts)で、ここは結果を配列に写すだけ。 */
export function simulate(netlist: Netlist, options: SimOptions): SimResult {
  const dt = options.dt ?? DEFAULT_DT;
  const stepper = createStepper(netlist, { dt, thermalNoise: options.thermalNoise });
  const steps = Math.round(options.duration / dt);
  const { nodeCount } = netlist;

  // 記録するのは n0 以降のステップだけ(T129。recordFromS)。計算は 0 から全ステップ
  const n0 = options.recordFromS === undefined ? 0 : Math.min(steps + 1, Math.max(0, Math.ceil((options.recordFromS - dt / 2) / dt - 1e-9)));
  const len = steps + 1 - n0;
  const times = new Float64Array(len);
  const voltages: Float64Array[] = Array.from({ length: nodeCount }, () => new Float64Array(len));
  const currents: Record<string, Float64Array> = {};
  const ids = stepper.currentIds;
  const series = ids.map((id) => (currents[id] = new Float64Array(len)));

  for (let n = 0; n <= steps; n++) {
    stepper.step();
    const r = n - n0; // 記録の配列の添字。負(記録前)のステップは写さない
    if (r < 0) continue;
    times[r] = n * dt;
    for (let k = 1; k < nodeCount; k++) voltages[k][r] = stepper.voltage(k);
    for (let i = 0; i < ids.length; i++) series[i][r] = stepper.current(ids[i]);
  }

  return { times, voltages, currents, short: stepper.short, spark: stepper.spark, warnings: [...stepper.warnings] };
}
