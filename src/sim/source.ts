import { bandNoise } from './noise';
import type { AmMod, PeriodicWave, SourceParams, Wave, WaveParams } from './types';

export const WAVES: readonly Wave[] = ['sine', 'square', 'triangle', 'saw', 'noise', 'pluck', 'bits'];

/** 雑音の種の最大(2^31 − 1) */
export const SEED_MAX = 2147483647;

/** 方形波の境目を浮動小数の誤差でぶらさないためのずらし(周期の割合) */
const SQUARE_EPS = 1e-9;

const frac = (x: number): number => x - Math.floor(x);

/** 周期 1 の波形。x は周期を単位にした位相。振れ幅は ±1、x = 0 で sine と triangle は 0・square は +1。 */
export function waveShape(wave: PeriodicWave, x: number, duty = 0.5): number {
  switch (wave) {
    case 'sine':
      return Math.sin(2 * Math.PI * x);
    case 'square':
      return frac(x + SQUARE_EPS) < duty ? 1 : -1;
    case 'triangle': {
      // 0 から上がり、1/4 周期で +1、3/4 周期で −1
      const f = frac(x);
      if (f < 0.25) return 4 * f;
      if (f < 0.75) return 2 - 4 * f;
      return 4 * f - 4;
    }
    case 'saw':
      // x = 0 で 0、周期の半ばで +1 から −1 へ落ちる
      return 2 * frac(x + 0.5) - 1;
  }
}

/** はじいた音の倍音の数と、基本の減衰の時定数 [s](k 倍音の時定数は PLUCK_DECAY_S/√k) */
export const PLUCK_HARMONICS = 6;
export const PLUCK_DECAY_S = 0.1;

/** はじいた音の波形(振れ幅 1)。t = 0 に 1 回はじくだけ。t < 0 は 0。 */
export function pluckShape(hz: number, t: number): number {
  if (t < 0) return 0;
  let sum = 0;
  for (let k = 1; k <= PLUCK_HARMONICS; k++) sum += (Math.exp((-t * Math.sqrt(k)) / PLUCK_DECAY_S) * Math.sin(2 * Math.PI * k * hz * t)) / k;
  return sum;
}

/** ビット列の x マス目(1 なら +1、0 なら −1)。端まで来たらくり返す。境目は方形波と同じずらしで決める。 */
function bitAt(bits: string, x: number): number {
  const n = bits.length;
  const i = Math.floor(x + SQUARE_EPS) % n;
  return bits[i < 0 ? i + n : i] === '1' ? 1 : -1;
}

/** 信号源の時刻 t [s] の起電力 [V]。 */
export const sourceEmf = (p: SourceParams, t: number): number => (p.extra ? waveEmf(p, t) + waveEmf(p.extra, t) : waveEmf(p, t));

/** 波 1 つ分の、時刻 t [s] の電圧 [V]。 */
function waveEmf(p: WaveParams, t: number): number {
  const wave = p.wave ?? 'sine';
  const main =
    wave === 'noise'
      ? bandNoise(p.seed ?? 1, p.amplitude, p.hz, t)
      : wave === 'pluck'
        ? p.amplitude * pluckShape(p.hz, t)
        : wave === 'bits'
          ? p.amplitude * bitAt(p.bits ?? '01', p.hz * t)
          : p.amplitude * waveShape(wave, p.hz * t + (p.phase ?? 0), p.duty) * envelope(p.mod, t);
  return (p.offset ?? 0) + main;
}

/** AM の包絡線 1 + depth·sin(2π·hz·t)。mod がなければ 1。 */
function envelope(mod: AmMod | undefined, t: number): number {
  return mod ? 1 + mod.depth * Math.sin(2 * Math.PI * mod.hz * t) : 1;
}

type Fail = (path: string, msg: string) => never;

/**
 * 信号源の params を読む(数が有限、hz > 0、wave は WAVES のどれか。合成波 extra も同じ規則)。
 * 不正なら fail(場所, 理由) を呼ぶ。省略された wave・offset・extra は結果にも入れない。
 */
export function readSourceParams(v: unknown, path: string, fail: Fail): SourceParams {
  const p: SourceParams = readWaveParams(v, path, fail);
  const extra = (v as Record<string, unknown>).extra; // readWaveParams がオブジェクトだと確かめた
  if (extra !== undefined) p.extra = readWaveParams(extra, `${path}.extra`, fail);
  return p;
}

/** 波 1 つ分の設定を読む。 */
function readWaveParams(v: unknown, path: string, fail: Fail): WaveParams {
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
  const readMod = (u: unknown, at: string): AmMod => {
    const m = obj(u, at);
    const depth = finite(m.depth, `${at}.depth`);
    if (depth < 0 || depth > 1) fail(`${at}.depth`, 'は 0 以上 1 以下でなければなりません');
    return { depth, hz: positive(m.hz, `${at}.hz`) };
  };
  const o = obj(v, path);
  const p: WaveParams = { amplitude: finite(o.amplitude, `${path}.amplitude`), hz: positive(o.hz, `${path}.hz`) };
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
  if (o.phase !== undefined) p.phase = finite(o.phase, `${path}.phase`);
  if (o.duty !== undefined) {
    const d = finite(o.duty, `${path}.duty`);
    if (d <= 0 || d >= 1) fail(`${path}.duty`, 'は 0 より大きく 1 より小さい数でなければなりません');
    p.duty = d;
  }
  if (o.bits !== undefined) {
    if (typeof o.bits !== 'string' || !/^[01]{2,16}$/.test(o.bits)) fail(`${path}.bits`, 'は 0 と 1 の 2〜16 文字でなければなりません');
    p.bits = o.bits as string;
  }
  if (p.wave === 'bits' && p.bits === undefined) fail(`${path}.bits`, 'はビット列に必要です');
  if (o.mod !== undefined) {
    if (p.wave === 'noise') fail(`${path}.mod`, 'は雑音には付けられません');
    if (p.wave === 'bits') fail(`${path}.mod`, 'はビット列には付けられません');
    if (p.wave === 'pluck') fail(`${path}.mod`, 'ははじいた音には付けられません');
    p.mod = readMod(o.mod, `${path}.mod`);
  }
  return p;
}
