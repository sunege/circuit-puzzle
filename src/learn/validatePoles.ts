// 極・零点の図(`poles`)の検証(T329)。
import { coefValue } from './bode';
import type { PolesFigure, PolesSystem } from './types';
import { arr, fail, num, obj, optTrue } from './validate';
import { coef } from './validateBode';
import { paramsOf, short } from './validatePlot';

function coefs(v: unknown, path: string, min: number, params: Record<string, number>): (number | string)[] {
  const list = arr(v, path);
  if (list.length < min || list.length > 5) fail(path, `は ${min}〜5 個でなければなりません`);
  return list.map((c, i) => coef(c, `${path}[${i}]`, params));
}

function system(v: unknown, path: string, params: Record<string, number>): PolesSystem {
  const o = obj(v, path);
  const out: PolesSystem = { num: coefs(o.num, `${path}.num`, 1, params), den: coefs(o.den, `${path}.den`, 2, params) };
  if (coefValue(out.den[0]!, params) === 0) fail(`${path}.den[0]`, 'は 0 にできません');
  if (out.num.every((c) => coefValue(c, params) === 0)) fail(`${path}.num`, 'は全部を 0 にできません');
  if (o.label !== undefined) out.label = short(o.label, `${path}.label`, 12);
  return out;
}

function range(v: unknown, path: string): { min: number; max: number } {
  const o = obj(v, path);
  const out = { min: num(o.min, `${path}.min`), max: num(o.max, `${path}.max`) };
  if (!(out.min < out.max)) fail(`${path}.max`, `は min(${out.min})より大きくなければなりません`);
  return out;
}

/** caption は呼ぶ側(validate.ts の figure)が足す */
export function polesFigure(o: Record<string, unknown>, path: string): PolesFigure {
  const params = o.params === undefined ? undefined : paramsOf(o.params, `${path}.params`);
  const list = arr(o.systems, `${path}.systems`);
  if (list.length < 1 || list.length > 3) fail(`${path}.systems`, 'は 1〜3 個でなければなりません');
  const out: PolesFigure = { kind: 'poles', systems: list.map((s, i) => system(s, `${path}.systems[${i}]`, params ?? {})) };
  if (params) out.params = params;
  if (o.re !== undefined) out.re = range(o.re, `${path}.re`);
  if (o.im !== undefined) out.im = range(o.im, `${path}.im`);
  if (o.circle !== undefined) {
    const c = obj(o.circle, `${path}.circle`);
    const r = coef(c.r, `${path}.circle.r`, params ?? {});
    if (!(coefValue(r, params) > 0)) fail(`${path}.circle.r`, 'は 0 より大きい値でなければなりません');
    out.circle = { r, ...(c.label !== undefined ? { label: short(c.label, `${path}.circle.label`, 8) } : {}) };
  }
  if (optTrue(o.values, `${path}.values`)) out.values = true;
  return out;
}
