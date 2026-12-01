import { bandNoise } from './noise';
import type { PeriodicWave, SourceParams, Wave } from './types';

export const WAVES: readonly Wave[] = ['sine', 'square', 'triangle', 'noise'];

/** 雑音の種の最大(2^31 − 1) */
export const SEED_MAX = 2147483647;

/** 方形波の境目を浮動小数の誤差でぶらさないためのずらし(周期の割合) */
const SQUARE_EPS = 1e-9;

const frac = (x: number): number => x - Math.floor(x);

/** 周期 1 の波形。x は周期を単位にした位相。振れ幅は ±1、x = 0 で sine と triangle は 0・square は +1。 */
export function waveShape(wave: PeriodicWave, x: number): number {
  switch (wave) {
    case 'sine':
      return Math.sin(2 * Math.PI * x);
    case 'square':
      return frac(x + SQUARE_EPS) < 0.5 ? 1 : -1;
    case 'triangle': {
      // 0 から上がり、1/4 周期で +1、3/4 周期で −1
      const f = frac(x);
      if (f < 0.25) return 4 * f;
      if (f < 0.75) return 2 - 4 * f;
      return 4 * f - 4;
    }
  }
}

/** 信号源の時刻 t [s] の起電力 [V]。 */
export function sourceEmf(p: SourceParams, t: number): number {
  const wave = p.wave ?? 'sine';
  const main = wave === 'noise' ? bandNoise(p.seed ?? 1, p.amplitude, p.hz, t) : p.amplitude * waveShape(wave, p.hz * t);
  let v = (p.offset ?? 0) + main;
  if (p.extra) v += p.extra.amplitude * Math.sin(2 * Math.PI * p.extra.hz * t);
  return v;
}

type Fail = (path: string, msg: string) => never;

/**
 * 信号源の params を読む(数が有限、hz > 0、wave は 4 つのどれか、extra も同じ)。
 * 不正なら fail(場所, 理由) を呼ぶ。省略された wave・offset・extra は結果にも入れない。
 */
export function readSourceParams(v: unknown, path: string, fail: Fail): SourceParams {
  const obj = (u: unknown, at: string): Record<string, unknown> => {
    if (typeof u !== 'object' || u === null || Array.isArray(u)) fail(at, 'はオブジェクトでなければなりません');
    return u as Record<string, unknown>;
  };
  const finite = (u: unknown, at: string): number => {
    if (typeof u !== 'number' || !Number.isFinite(u)) fail(at, 'は有限の数でなければなりません');
    return u as number;
  };
  const positive = (u: unknown, at: string): number => {
    const n = finite(u, at);
    if (n <= 0) fail(at, 'は正の数でなければなりません');
    return n;
  };
  const o = obj(v, path);
  const p: SourceParams = { amplitude: finite(o.amplitude, `${path}.amplitude`), hz: positive(o.hz, `${path}.hz`) };
  if (o.wave !== undefined) {
    if (!WAVES.includes(o.wave as Wave)) fail(`${path}.wave`, `は ${WAVES.join(' / ')} のどれかでなければなりません`);
    p.wave = o.wave as Wave;
  }
  if (o.seed !== undefined) {
    const n = finite(o.seed, `${path}.seed`);
    if (!Number.isInteger(n) || n < 0 || n > SEED_MAX) fail(`${path}.seed`, `は 0〜${SEED_MAX} の整数でなければなりません`);
    p.seed = n;
  }
  if (o.offset !== undefined) p.offset = finite(o.offset, `${path}.offset`);
  if (o.extra !== undefined) {
    const e = obj(o.extra, `${path}.extra`);
    p.extra = { amplitude: finite(e.amplitude, `${path}.extra.amplitude`), hz: positive(e.hz, `${path}.extra.hz`) };
  }
  return p;
}
