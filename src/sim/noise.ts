import type { ElementSpec, SimOptions } from './types';

// 信号源の「雑音」(T138)と抵抗の熱雑音(T139)。時刻 t と種だけで決まる純粋な関数(乱数の状態を持たない)。

/** 32 ビットの整数を混ぜる(murmur3 の最後の混ぜ方)。 */
export function mix32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** 列 stream の k 番目(k ≥ 0 の整数)の標準正規乱数(Box–Muller)。同じ引数なら必ず同じ値。 */
export function noiseGauss(stream: number, k: number): number {
  const a = mix32(stream ^ mix32(2 * k + 1));
  const b = mix32(mix32(stream + 0x9e3779b9) ^ mix32(2 * k + 2));
  const u1 = (a + 1) / 4294967297;
  const u2 = b / 4294967296;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** 雑音の点の間隔は 1 / (NOISE_POINTS_PER_HZ · hz)。 */
export const NOISE_POINTS_PER_HZ = 4;

/**
 * 帯域の雑音(時刻 t の値)。間隔 h = 1/(4·hz) の正規乱数の点を直線でつなぐ。
 * 実効値が amplitude / 3 になるようにそろえる(ほとんど(約 99.7%)が ±amplitude に入る)。
 */
export function bandNoise(seed: number, amplitude: number, hz: number, t: number): number {
  const x = t * NOISE_POINTS_PER_HZ * hz;
  const k = Math.floor(x);
  const u = x - k;
  const s = mix32(seed);
  const g = (1 - u) * noiseGauss(s, k) + u * noiseGauss(s, k + 1);
  return (amplitude / 3) * Math.sqrt(1.5) * g;
}

/** ボルツマン定数 [J/K](T139) */
export const BOLTZMANN = 1.380649e-23;

export interface ThermalSource {
  /** elements の並びの添字 */
  index: number;
  stream: number;
  /** 電流の標準偏差 [A] */
  sigma: number;
}

/** 熱雑音を並べる抵抗ごとの列と強さ。thermal が undefined なら空。 */
export function thermalSources(elements: ElementSpec[], thermal: SimOptions['thermalNoise'], dt: number): ThermalSource[] {
  if (!thermal) return [];
  const kt = BOLTZMANN * (thermal.kelvin ?? 300);
  const out: ThermalSource[] = [];
  elements.forEach((el, j) => {
    if (el.kind !== 'resistor' || !(el.ohms > 0)) return;
    out.push({ index: j, stream: mix32(thermal.seed + Math.imul(j + 1, 0x9e3779b9)), sigma: Math.sqrt((2 * kt) / (el.ohms * dt)) });
  });
  return out;
}
