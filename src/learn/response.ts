// 応答の図の、描く前の計算(T330。純粋)。状態方程式を 4 次のルンゲ・クッタで進める。
import { coefValue } from './bode';
import { autoRange, ticksBetween } from './plot';
import type { Tick } from './plot';
import { polyRoots } from './roots';
import type { ResponseFigure } from './types';

export const RESPONSE_POINTS = 401;
const MIN_STEPS = 4000; // tMax をこれ以上に分ける
const PER_POLE = 50; // いちばん速い極の時定数をこれ以上に分ける

export interface ResponseData {
  ts: number[]; // RESPONSE_POINTS 個(0〜tMax の等間隔)
  curves: number[][];
  yRange: [number, number];
  yTicks: Tick[];
}

/**
 * H(s) = num / den(降べき。num は den 以下の個数)の、0〜tMax の等間隔 n 点の出力。
 * 可制御標準形 ẋ = Ax + Bu、y = Cx + Du。インパルスは x(0) = B・u = 0、ステップは x(0) = 0・u = 1。
 */
export function responseSamples(num: number[], den: number[], input: ResponseFigure['input'], tMax: number, n = RESPONSE_POINTS): number[] {
  const order = den.length - 1;
  const a = den.map((v) => v / den[0]!); // a[0] = 1
  const b = [...new Array<number>(den.length - num.length).fill(0), ...num].map((v) => v / den[0]!);
  const d = input === 'step' ? b[0]! : 0;
  const c = a.slice(1).map((ak, i) => b[i + 1]! - ak * b[0]!);
  const u = input === 'step' ? 1 : 0;

  // x0' = −a1 x0 − … − am x(m−1) + u、x(k)' = x(k−1)
  const derive = (x: readonly number[]): number[] =>
    x.map((_, k) => (k === 0 ? u - x.reduce((s, v, j) => s + a[j + 1]! * v, 0) : x[k - 1]!));
  const shift = (x: readonly number[], k: readonly number[], h: number): number[] => x.map((v, i) => v + k[i]! * h);
  const rk4 = (x: readonly number[], h: number): number[] => {
    const k1 = derive(x);
    const k2 = derive(shift(x, k1, h / 2));
    const k3 = derive(shift(x, k2, h / 2));
    const k4 = derive(shift(x, k3, h));
    return x.map((v, i) => v + (h / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!));
  };

  const fastest = Math.max(0, ...polyRoots(a).map((p) => Math.hypot(p.re, p.im)));
  const h = Math.min(1 / (PER_POLE * fastest), tMax / MIN_STEPS); // 極が原点だけなら 1/0 = ∞ なので後ろが残る
  const output = (x: readonly number[]): number => x.reduce((s, v, i) => s + c[i]! * v, d);

  let x = new Array<number>(order).fill(0);
  if (input === 'impulse') x[0] = 1;
  let t = 0;
  const out = [output(x)];
  for (let i = 1; i < n; i++) {
    const target = (tMax * i) / (n - 1);
    // 最後の一歩は、出力の時刻にちょうど止まるよう縮める(丸めの残りの小さな一歩は作らない)
    while (target - t > h * 1e-6) {
      const step = Math.min(h, target - t);
      x = rk4(x, step);
      t += step;
    }
    t = target;
    out.push(output(x));
  }
  return out;
}

/** 検証を通った図を受け取る。縦の範囲は関数のグラフと同じ決め方 */
export function responseData(fig: ResponseFigure): ResponseData {
  const ts = Array.from({ length: RESPONSE_POINTS }, (_, i) => (fig.tMax * i) / (RESPONSE_POINTS - 1));
  const curves = fig.curves.map((c) => {
    const num = c.num.map((v) => coefValue(v, fig.params));
    const den = c.den.map((v) => coefValue(v, fig.params));
    return responseSamples(num, den, fig.input, fig.tMax);
  });
  const yRange = autoRange(curves.map((ys) => ys.map((v) => (Number.isFinite(v) ? v : null))));
  return { ts, curves, yRange, yTicks: ticksBetween(yRange[0], yRange[1]) };
}

/** 読み上げ */
export function responseLabel(fig: ResponseFigure): string {
  const name = fig.input === 'step' ? 'ステップ応答' : 'インパルス応答';
  const labels = fig.curves.flatMap((c) => (c.label !== undefined ? [c.label] : []));
  const head = labels.length > 0 ? `${name}: ${labels.join('、')}` : name;
  const texts = [...(fig.marks ?? []), ...(fig.points ?? [])].flatMap((m) => (m.text !== undefined ? [m.text] : []));
  return [head, ...texts].join('、');
}
