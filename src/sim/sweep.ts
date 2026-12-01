// 周波数特性(T131)。信号源を 1 つの周波数の正弦波にして計算し、出力の大きさと位相を測る。純粋。
import { readProbe } from './probe';
import type { Probe } from './probe';
import { simulate } from './transient';
import type { Netlist } from './types';

/** 待つ周期の数・測る周期の数・1 周期の点の数。 */
export const SWEEP_SETTLE = 15;
export const SWEEP_MEASURE = 5;
export const SWEEP_PPP = 200;

export interface ResponsePoint {
  /** 利得 [dB] = 20·log10(出力の振幅 / amplitude) */
  db: number;
  /** 位相 [度](−180〜180。入力の sin に対する出力の進み) */
  phaseDeg: number;
}

/**
 * netlist(信号源が周波数 hz・振幅 amplitude の正弦波になっているもの)を計算し、測定点ごとの利得と位相を返す。
 * SWEEP_SETTLE + SWEEP_MEASURE 周期ぶん計算し、後ろの SWEEP_MEASURE 周期でその周波数の成分(1 本だけの DFT)を取る。
 */
export function responseAt(netlist: Netlist, probes: Probe[], hz: number, amplitude: number): ResponsePoint[] {
  const periods = SWEEP_SETTLE + SWEEP_MEASURE;
  const sim = simulate(netlist, { duration: periods / hz, dt: 1 / (SWEEP_PPP * hz) });
  const first = SWEEP_SETTLE * SWEEP_PPP + 1;
  const last = periods * SWEEP_PPP;
  const n = last - first + 1;
  const w = 2 * Math.PI * hz;
  return probes.map((probe) => {
    const y = readProbe(sim, probe);
    let s = 0;
    let c = 0;
    for (let i = first; i <= last; i++) {
      const ph = w * sim.times[i];
      s += y[i] * Math.sin(ph);
      c += y[i] * Math.cos(ph);
    }
    const a = (2 * Math.hypot(s, c)) / n;
    return { db: 20 * Math.log10(a / amplitude), phaseDeg: (Math.atan2(c, s) * 180) / Math.PI };
  });
}

/** fMin から fMax まで、1 デケードに perDecade 点(fMin·10^(k/perDecade)。両端を含む)。 */
export function sweepFrequencies(fMin: number, fMax: number, perDecade = 10): number[] {
  const count = Math.round(Math.log10(fMax / fMin) * perDecade);
  return Array.from({ length: count + 1 }, (_, k) => (k === count ? fMax : fMin * Math.pow(10, k / perDecade)));
}
