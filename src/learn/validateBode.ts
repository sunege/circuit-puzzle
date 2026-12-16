// 周波数特性の図(`bode`)の検証(T324)。
import { coefValue } from './bode';
import { ExprError, exprNames, parseExpr } from './expr';
import type { BodeCurve, BodeFigure } from './types';
import { arr, fail, num, obj, optTrue, str } from './validate';
import { paramsOf, short } from './validatePlot';

/** 数か、params・定数だけを使う式。値が有限であること */
export function coef(v: unknown, path: string, params: Record<string, number>): number | string {
  if (typeof v !== 'string') return num(v, path);
  try {
    const unknown = exprNames(parseExpr(v)).find((n) => !Object.hasOwn(params, n));
    if (unknown === 'x') fail(path, 'の式: x・t は使えません');
    if (unknown !== undefined) fail(path, `の式: 知らない名前 ${unknown}`);
  } catch (e) {
    if (e instanceof ExprError) return fail(path, `の式: ${e.message}`);
    throw e;
  }
  if (!Number.isFinite(coefValue(v, params))) fail(path, 'の値が有限ではありません');
  return v;
}

function coefs(v: unknown, path: string, params: Record<string, number>): (number | string)[] {
  const list = arr(v, path);
  if (list.length < 1 || list.length > 6) fail(path, 'は 1〜6 個でなければなりません');
  return list.map((c, i) => coef(c, `${path}[${i}]`, params));
}

function curve(v: unknown, path: string, params: Record<string, number>): BodeCurve {
  const o = obj(v, path);
  const out: BodeCurve = { num: coefs(o.num, `${path}.num`, params), den: coefs(o.den, `${path}.den`, params) };
  if (coefValue(out.den[0]!, params) === 0) fail(`${path}.den[0]`, 'は 0 にできません');
  if (o.label !== undefined) out.label = short(o.label, `${path}.label`, 12);
  return out;
}

/** caption は呼ぶ側(validate.ts の figure)が足す */
export function bodeFigure(o: Record<string, unknown>, path: string): BodeFigure {
  const params = o.params === undefined ? undefined : paramsOf(o.params, `${path}.params`);
  const list = arr(o.curves, `${path}.curves`);
  if (list.length < 1 || list.length > 3) fail(`${path}.curves`, 'は 1〜3 個でなければなりません');
  const curves = list.map((c, i) => curve(c, `${path}.curves[${i}]`, params ?? {}));
  const fMin = num(o.fMin, `${path}.fMin`);
  const fMax = num(o.fMax, `${path}.fMax`);
  if (!(fMin > 0)) fail(`${path}.fMin`, 'は 0 より大きい数でなければなりません');
  if (!(fMax / fMin >= 1.01 && fMax / fMin <= 1e6)) fail(`${path}.fMax`, 'は fMin の 1.01 倍以上 1e6 倍以下でなければなりません');
  const inRange = (v: unknown, p: string): number => {
    const f = num(v, p);
    if (f < fMin || f > fMax) fail(p, `は ${fMin}〜${fMax} でなければなりません`);
    return f;
  };
  const out: BodeFigure = { kind: 'bode', curves, fMin, fMax };
  if (params) out.params = params;
  if (o.gain !== undefined) {
    const gain = str(o.gain, `${path}.gain`);
    if (gain !== 'db' && gain !== 'ratio') fail(`${path}.gain`, 'は db か ratio でなければなりません');
    out.gain = gain as 'db' | 'ratio';
  }
  if (optTrue(o.phase, `${path}.phase`)) out.phase = true;
  if (o.marks !== undefined) {
    const marks = arr(o.marks, `${path}.marks`);
    if (marks.length > 3) fail(`${path}.marks`, 'は 3 個までです');
    out.marks = marks.map((v, i) => {
      const p = `${path}.marks[${i}]`;
      const m = obj(v, p);
      return { f: inRange(m.f, `${p}.f`), text: short(m.text, `${p}.text`, 16) };
    });
  }
  if (o.points !== undefined) {
    const points = arr(o.points, `${path}.points`);
    if (points.length > 12) fail(`${path}.points`, 'は 12 個までです');
    out.points = points.map((v, i) => {
      const p = `${path}.points[${i}]`;
      const m = obj(v, p);
      const point: NonNullable<BodeFigure['points']>[number] = { f: inRange(m.f, `${p}.f`), gain: num(m.gain, `${p}.gain`) };
      if (m.curve !== undefined) {
        const c = num(m.curve, `${p}.curve`);
        if (!Number.isInteger(c) || c < 0 || c >= curves.length) fail(`${p}.curve`, `は 0〜${curves.length - 1} の整数でなければなりません`);
        point.curve = c;
      }
      if (m.text !== undefined) point.text = short(m.text, `${p}.text`, 16);
      return point;
    });
  }
  return out;
}
