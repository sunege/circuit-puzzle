// 関数のグラフの図(`plot`)の検証(T321)。
import { ExprError, RESERVED_NAMES, exprNames, parseExpr } from './expr';
import type { Expr } from './expr';
import { plotSamples, plotXs } from './plot';
import type { PlotAxis, PlotCurve, PlotFigure, PlotMark } from './types';
import { arr, fail, num, obj, optTrue, str } from './validate';

export function short(v: unknown, path: string, max: number): string {
  const s = str(v, path);
  if ([...s].length > max) fail(path, `は ${max} 文字までです`);
  return s;
}

function axis(v: unknown, path: string): PlotAxis {
  const o = obj(v, path);
  const out: PlotAxis = { from: num(o.from, `${path}.from`), to: num(o.to, `${path}.to`) };
  if (!(out.from < out.to)) fail(`${path}.to`, `は from(${out.from})より大きくなければなりません`);
  if (o.label !== undefined) out.label = str(o.label, `${path}.label`);
  if (o.step !== undefined) {
    out.step = num(o.step, `${path}.step`);
    if (!(out.step > 0)) fail(`${path}.step`, 'は 0 より大きい数でなければなりません');
  }
  return out;
}

export function paramsOf(v: unknown, path: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, raw] of Object.entries(obj(v, path))) {
    const p = `${path}.${name}`;
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) fail(p, 'の名前は英字で始まる英数字と _ でなければなりません');
    if (RESERVED_NAMES.includes(name)) fail(p, `の名前 ${name} は予約されています`);
    out[name] = num(raw, p);
  }
  return out;
}

function curve(v: unknown, path: string, xs: number[], params: Record<string, number>): PlotCurve {
  const o = obj(v, path);
  const y = str(o.y, `${path}.y`);
  let expr: Expr;
  try {
    expr = parseExpr(y);
  } catch (e) {
    if (e instanceof ExprError) return fail(`${path}.y`, `の式: ${e.message}`);
    throw e;
  }
  const unknown = exprNames(expr).find((n) => n !== 'x' && !Object.hasOwn(params, n));
  if (unknown !== undefined) fail(`${path}.y`, `の式: 知らない名前 ${unknown}`);
  if (plotSamples(expr, xs, params).filter((s) => s !== null).length < 2) fail(`${path}.y`, 'は x の範囲に描ける点が 2 つ以上必要です');
  const out: PlotCurve = { y };
  if (o.label !== undefined) out.label = short(o.label, `${path}.label`, 12);
  if (optTrue(o.dash, `${path}.dash`)) out.dash = true;
  return out;
}

function mark(v: unknown, path: string, x: PlotAxis, y: PlotAxis | undefined): PlotMark {
  const o = obj(v, path);
  const out: PlotMark = { text: short(o.text, `${path}.text`, 16) };
  if (o.x === undefined && o.y === undefined) fail(path, 'は x か y の少なくとも一方が必要です');
  for (const [k, range] of [['x', x], ['y', y]] as const) {
    if (o[k] === undefined) continue;
    const n = num(o[k], `${path}.${k}`);
    if (range && (n < range.from || n > range.to)) fail(`${path}.${k}`, `は ${range.from}〜${range.to} でなければなりません`);
    out[k] = n;
  }
  return out;
}

/** caption は呼ぶ側(validate.ts の figure)が足す */
export function plotFigure(o: Record<string, unknown>, path: string): PlotFigure {
  const x: PlotFigure['x'] = axis(o.x, `${path}.x`);
  if (optTrue(obj(o.x, `${path}.x`).pi, `${path}.x.pi`)) x.pi = true;
  const y = o.y === undefined ? undefined : axis(o.y, `${path}.y`);
  const params = o.params === undefined ? undefined : paramsOf(o.params, `${path}.params`);
  const list = arr(o.curves, `${path}.curves`);
  if (list.length < 1 || list.length > 4) fail(`${path}.curves`, 'は 1〜4 個でなければなりません');
  const xs = plotXs(x.from, x.to);
  const out: PlotFigure = { kind: 'plot', x, curves: list.map((c, i) => curve(c, `${path}.curves[${i}]`, xs, params ?? {})) };
  if (y) out.y = y;
  if (params) out.params = params;
  if (o.marks !== undefined) {
    const marks = arr(o.marks, `${path}.marks`);
    if (marks.length > 4) fail(`${path}.marks`, 'は 4 個までです');
    out.marks = marks.map((m, i) => mark(m, `${path}.marks[${i}]`, x, y));
  }
  if (o.circle !== undefined) {
    const c = obj(o.circle, `${path}.circle`);
    const angle = num(c.angle, `${path}.circle.angle`);
    if (angle < x.from || angle > x.to) fail(`${path}.circle.angle`, `は x の範囲 ${x.from}〜${x.to} の中でなければなりません`);
    // 円が縦に収まるよう、y は −1〜1 を含めて決めておく
    if (!y || y.from > -1 || y.to < 1) fail(`${path}.y`, 'は circle があるとき、−1〜1 を含めて書かなければなりません');
    out.circle = { angle };
    if (c.label !== undefined) out.circle.label = short(c.label, `${path}.circle.label`, 4);
  }
  return out;
}
