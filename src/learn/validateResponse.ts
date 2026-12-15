// 応答の図(`response`)の検証(T330)。
import { coefValue } from './bode';
import type { BodeCurve, ResponseFigure } from './types';
import { arr, fail, num, obj, str } from './validate';
import { coef } from './validateBode';
import { paramsOf, short } from './validatePlot';

function coefs(v: unknown, path: string, min: number, max: number, params: Record<string, number>): (number | string)[] {
  const list = arr(v, path);
  if (list.length < min || list.length > max) fail(path, `は ${min}〜${max} 個でなければなりません`);
  return list.map((c, i) => coef(c, `${path}[${i}]`, params));
}

function curve(v: unknown, path: string, input: ResponseFigure['input'], params: Record<string, number>): BodeCurve {
  const o = obj(v, path);
  const den = coefs(o.den, `${path}.den`, 2, 5, params);
  if (coefValue(den[0]!, params) === 0) fail(`${path}.den[0]`, 'は 0 にできません');
  const numList = coefs(o.num, `${path}.num`, 1, 5, params);
  if (numList.length > den.length) fail(`${path}.num`, 'は den より多くできません');
  if (input === 'impulse' && numList.length >= den.length) fail(`${path}.num`, 'は impulse では den より少なくなければなりません');
  const out: BodeCurve = { num: numList, den };
  if (o.label !== undefined) out.label = short(o.label, `${path}.label`, 12);
  return out;
}

/** caption は呼ぶ側(validate.ts の figure)が足す */
export function responseFigure(o: Record<string, unknown>, path: string): ResponseFigure {
  const input = str(o.input, `${path}.input`);
  if (input !== 'step' && input !== 'impulse') fail(`${path}.input`, 'は step か impulse でなければなりません');
  const kind = input as ResponseFigure['input'];
  const params = o.params === undefined ? undefined : paramsOf(o.params, `${path}.params`);
  const list = arr(o.curves, `${path}.curves`);
  if (list.length < 1 || list.length > 3) fail(`${path}.curves`, 'は 1〜3 個でなければなりません');
  const curves = list.map((c, i) => curve(c, `${path}.curves[${i}]`, kind, params ?? {}));
  const tMax = num(o.tMax, `${path}.tMax`);
  if (!(tMax > 0)) fail(`${path}.tMax`, 'は 0 より大きい数でなければなりません');
  const out: ResponseFigure = { kind: 'response', input: kind, curves, tMax };
  if (params) out.params = params;
  if (o.marks !== undefined) {
    const marks = arr(o.marks, `${path}.marks`);
    if (marks.length > 3) fail(`${path}.marks`, 'は 3 個までです');
    out.marks = marks.map((v, i) => {
      const p = `${path}.marks[${i}]`;
      const m = obj(v, p);
      const t = num(m.t, `${p}.t`);
      if (!(t > 0 && t <= tMax)) fail(`${p}.t`, `は 0 より大きく ${tMax} 以下でなければなりません`);
      return { t, text: short(m.text, `${p}.text`, 16) };
    });
  }
  if (o.points !== undefined) {
    const points = arr(o.points, `${path}.points`);
    if (points.length > 12) fail(`${path}.points`, 'は 12 個までです');
    out.points = points.map((v, i) => {
      const p = `${path}.points[${i}]`;
      const m = obj(v, p);
      const t = num(m.t, `${p}.t`);
      if (t < 0 || t > tMax) fail(`${p}.t`, `は 0〜${tMax} でなければなりません`);
      const point: NonNullable<ResponseFigure['points']>[number] = { t, y: num(m.y, `${p}.y`) };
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
