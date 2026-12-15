// 実係数の多項式の根(T329・T330)。DOM を使わない。
import { add, div, mul, polynomial } from './bode';
import type { Complex } from './bode';

export type Root = Complex;
export interface RootMark extends Root {
  count: number; // 重なりの数
}

const MAX_ITER = 500;
const SNAP = 1e-9; // 大きさのこれ倍より小さい実部・虚部は 0
const SAME = 1e-6; // 差が大きさのこれ倍より小さい根は重なり
const CLUSTER = 1e-2; // 重根かどうかを調べる近さ

const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
const abs = (a: Complex): number => Math.hypot(a.re, a.im);

/** s² + bs + c */
function quadratic(b: number, c: number): Root[] {
  let disc = b * b - 4 * c;
  if (Math.abs(disc) <= 1e-14 * b * b) disc = 0; // 重根の丸め
  if (disc < 0) {
    const im = Math.sqrt(-disc) / 2;
    return [{ re: -b / 2, im }, { re: -b / 2, im: -im }];
  }
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(disc)) / 2; // けた落ちしない方
  return q === 0 ? [{ re: 0, im: 0 }, { re: 0, im: 0 }] : [{ re: q, im: 0 }, { re: c / q, im: 0 }];
}

/** デュラン・ケルナー法。a は最高次が 1・定数項が 0 でない降べきの係数 */
function durandKerner(a: readonly number[]): Root[] {
  const n = a.length - 1;
  const radius = Math.max(...a.slice(1).map((v, i) => Math.abs(v) ** (1 / (i + 1))));
  const z: Root[] = Array.from({ length: n }, (_, k) => {
    const t = (2 * Math.PI * k) / n + 0.4;
    return { re: radius * Math.cos(t), im: radius * Math.sin(t) };
  });
  for (let iter = 0; iter < MAX_ITER; iter++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const zi = z[i]!;
      const others = z.reduce<Complex>((acc, zj, j) => (j === i ? acc : mul(acc, sub(zi, zj))), { re: 1, im: 0 });
      if (abs(others) === 0) {
        z[i] = add(zi, { re: radius * 1e-6, im: radius * 1e-6 }); // たまたま重なった近似はずらす
        moved = Infinity;
        continue;
      }
      const step = div(polynomial(a, zi), others);
      z[i] = sub(zi, step);
      moved = Math.max(moved, abs(step) / Math.max(abs(z[i]!), radius * 1e-3));
    }
    if (moved < 1e-15) break;
  }
  return z;
}

const derivative = (a: readonly number[]): number[] => a.slice(0, -1).map((v, i) => v * (a.length - 1 - i));

/**
 * 重根は反復の誤差が大きい(3 重で大きさの 1e-5 ほど)。近い根の固まりは、
 * 中心が本当に固まりの数の重根(p から m − 1 階の導関数まで 0)なら、その値に置き換える。
 */
function polishMultiple(a: readonly number[], z: Root[]): Root[] {
  const out = [...z];
  const done = new Set<number>();
  z.forEach((zi, i) => {
    if (done.has(i)) return;
    const members = z.flatMap((zj, j) => (!done.has(j) && abs(sub(zi, zj)) <= CLUSTER * abs(zi) ? [j] : []));
    const m = members.length;
    if (m < 2) return;
    const ds: number[][] = [[...a]];
    while (ds.length <= m) ds.push(derivative(ds[ds.length - 1]!));
    let c: Complex = members.reduce<Complex>((acc, j) => add(acc, { re: z[j]!.re / m, im: z[j]!.im / m }), { re: 0, im: 0 });
    for (let k = 0; k < 20; k++) {
      const slope = polynomial(ds[m]!, c);
      if (abs(slope) === 0) break;
      c = sub(c, div(polynomial(ds[m - 1]!, c), slope));
    }
    const isZero = (p: readonly number[]): boolean => {
      const size = p.reduce((acc, v) => acc * abs(c) + Math.abs(v), 0);
      return abs(polynomial(p, c)) <= 1e-12 * size;
    };
    if (!ds.slice(0, m).every(isZero)) return;
    for (const j of members) {
      out[j] = c;
      done.add(j);
    }
  });
  return out;
}

/** 丸めの小さな値を 0 にし、共役の組を虚部の符号だけが違う同じ値にそろえる */
function tidy(roots: readonly Root[]): Root[] {
  const list = roots.map((r) => {
    const size = abs(r);
    return { re: Math.abs(r.re) < SNAP * size ? 0 : r.re + 0, im: Math.abs(r.im) < SNAP * size ? 0 : r.im + 0 };
  });
  const out = list.filter((r) => r.im === 0);
  const lower = list.filter((r) => r.im < 0);
  for (const u of list.filter((r) => r.im > 0)) {
    const conj = { re: u.re, im: -u.im };
    const dist = lower.map((l) => abs(sub(l, conj)));
    const l = lower.length > 0 ? lower.splice(dist.indexOf(Math.min(...dist)), 1)[0]! : conj;
    const re = (u.re + l.re) / 2;
    const im = (u.im - l.im) / 2;
    out.push({ re, im }, { re, im: -im });
  }
  return [...out, ...lower];
}

/** 降べきの係数の多項式の根。実部の小さい順、同じなら虚部の大きい順。先頭の 0 は落とす */
export function polyRoots(coefs: readonly number[]): Root[] {
  const first = coefs.findIndex((c) => c !== 0);
  if (first < 0) return [];
  let c = coefs.slice(first);
  const roots: Root[] = [];
  while (c.length > 1 && c[c.length - 1] === 0) {
    roots.push({ re: 0, im: 0 }); // 末尾の 0 は原点の根
    c = c.slice(0, -1);
  }
  const a = c.map((v) => v / c[0]!);
  if (a.length === 2) roots.push({ re: -a[1]!, im: 0 });
  else if (a.length === 3) roots.push(...quadratic(a[1]!, a[2]!));
  else if (a.length > 3) roots.push(...polishMultiple(a, durandKerner(a)));
  return tidy(roots).sort((x, y) => x.re - y.re || y.im - x.im);
}

/** 重なった根をまとめる */
export function rootMarks(roots: readonly Root[]): RootMark[] {
  const groups: Root[][] = [];
  for (const r of roots) {
    const g = groups.find((g) => abs(sub(g[0]!, r)) <= SAME * Math.max(abs(g[0]!), abs(r)));
    if (g) g.push(r);
    else groups.push([r]);
  }
  return groups.map((g) => ({
    re: g.reduce((s, r) => s + r.re, 0) / g.length + 0,
    im: g.reduce((s, r) => s + r.im, 0) / g.length + 0,
    count: g.length,
  }));
}
