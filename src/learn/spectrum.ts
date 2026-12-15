// 単元のスペクトルの図の、描く前の計算(T331。純粋)。
// 窓を掛けないフーリエ係数を、周期のちょうど整数倍の区間で求める(実験室の ui/spectrum.ts の FFT とは別)。
import type { StageDef } from '../stages/types';
import { ticksBetween } from './plot';
import type { Tick } from './plot';
import type { SpectrumFigure } from './types';
import { figureSim, simSeries, sliceLine } from './wave';

const HIDDEN_AMP = 0.01; // これより小さい成分は読み上げない [V]

/** k = 1〜n 倍の振幅 (2/T)|∫ v e^{-j2πk f0 t} dt|。台形則で、区間の端は線形補間する */
export function harmonicAmps(times: ArrayLike<number>, values: ArrayLike<number>, fromS: number, toS: number, f0: number, n: number): number[] {
  const pts = sliceLine(times, values, fromS, toS);
  return Array.from({ length: n }, (_, i) => {
    const w = 2 * Math.PI * (i + 1) * f0;
    const at = pts.map((p) => ({ t: p.t, re: p.v * Math.cos(w * p.t), im: -p.v * Math.sin(w * p.t) }));
    let re = 0;
    let im = 0;
    for (let k = 1; k < at.length; k++) {
      const a = at[k - 1]!;
      const b = at[k]!;
      re += ((a.re + b.re) / 2) * (b.t - a.t);
      im += ((a.im + b.im) / 2) * (b.t - a.t);
    }
    return (2 / (toS - fromS)) * Math.hypot(re, im);
  });
}

export interface SpectrumData {
  amps: number[]; // 1 倍から harmonics 倍まで [V]
  yMax: number; // 縦軸の上端 [V](下端は 0)
  yTicks: Tick[];
}

/** 1・2・5 の区切りに切り上げる(全部 0 なら 1) */
function niceCeil(v: number): number {
  if (!(v > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const f = [1, 2, 5].find((k) => v <= k * pow * (1 + 1e-9)) ?? 10;
  return Number((f * pow).toPrecision(10));
}

const cache = new WeakMap<SpectrumFigure, SpectrumData>();

/** スペクトルの図のデータ。図ごとにメモ化する */
export function spectrumFigureData(stage: StageDef, fig: SpectrumFigure): SpectrumData {
  let data = cache.get(fig);
  if (!data) {
    const { ev, sim } = figureSim(stage, fig);
    const { values } = simSeries(stage, ev, sim, fig.probe);
    const amps = harmonicAmps(sim.times, values, fig.fromS, stage.durationS, fig.fundamental, fig.harmonics);
    const yMax = niceCeil(Math.max(...amps, ...(fig.expect ?? [])));
    data = { amps, yMax, yTicks: ticksBetween(0, yMax) };
    cache.set(fig, data);
  }
  return data;
}

/** 読み上げ。「スペクトル: 1 倍 5.10 V、3 倍 0.87 V」 */
export function spectrumLabel(fig: SpectrumFigure, amps: readonly number[]): string {
  const texts = amps.flatMap((a, i) => (a >= HIDDEN_AMP ? [`${i + 1} 倍 ${a.toFixed(2)} V`] : []));
  return `スペクトル: ${texts.length > 0 ? texts.join('、') : `${fig.probe} に ${HIDDEN_AMP} V 以上の成分なし`}`;
}
