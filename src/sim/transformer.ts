import type { NodeId } from './types';
import { stampCurrent } from './stamps';
import type { System } from './stamps';

/** トランス(T188)の定数: 一次のインダクタンス [H]・結合係数・一次の巻線抵抗 [Ω] */
export const XF_PRIMARY_H = 10;
export const XF_COUPLING = 0.999;
export const XF_PRIMARY_OHMS = 100;

/** 後退オイラーの結合コイル。i_n = H·i_prev + Γ·v_n(Γ は対称なので 3 つ、H は 2×2 の 4 つ)。 */
export interface TransformerModel {
  g11: number;
  g12: number;
  g22: number;
  h11: number;
  h12: number;
  h21: number;
  h22: number;
}

/**
 * Δt と巻数比 n(一次 : 二次 = n : 1)から Γ・H を求める。
 * L2 = L1/n²、M = k·√(L1·L2)、R2 = R1/n²。A = L/Δt + diag(R1, R2)、Γ = A⁻¹、H = Γ·(L/Δt)。
 */
export function transformerModel(ratio: number, dt: number): TransformerModel {
  const l1 = XF_PRIMARY_H;
  const l2 = l1 / (ratio * ratio);
  const m = XF_COUPLING * Math.sqrt(l1 * l2);
  const r1 = XF_PRIMARY_OHMS;
  const r2 = r1 / (ratio * ratio);
  const b11 = l1 / dt;
  const b12 = m / dt;
  const b22 = l2 / dt;
  const a11 = b11 + r1;
  const a22 = b22 + r2;
  const det = a11 * a22 - b12 * b12;
  const g11 = a22 / det;
  const g12 = -b12 / det;
  const g22 = a11 / det;
  return {
    g11,
    g12,
    g22,
    h11: g11 * b11 + g12 * b12,
    h12: g11 * b12 + g12 * b22,
    h21: g12 * b11 + g22 * b12,
    h22: g12 * b12 + g22 * b22,
  };
}

/** 直前の電流 (i1, i2) から今の電流 (i1, i2) を出す(v1 = v(p1) − v(p2)、v2 = v(s1) − v(s2))。 */
export function transformerCurrents(md: TransformerModel, prev: readonly [number, number], v1: number, v2: number): [number, number] {
  return [
    md.h11 * prev[0] + md.h12 * prev[1] + md.g11 * v1 + md.g12 * v2,
    md.h21 * prev[0] + md.h22 * prev[1] + md.g12 * v1 + md.g22 * v2,
  ];
}

/** トランスのスタンプ。p1 と s1 が巻き始め(点)。i1 は p1 → p2、i2 は s1 → s2 へ流れる。 */
export function stampTransformer(
  sys: System,
  p1: NodeId,
  p2: NodeId,
  s1: NodeId,
  s2: NodeId,
  md: TransformerModel,
  prev: readonly [number, number],
): void {
  const add = (row: NodeId, col: NodeId, g: number): void => {
    if (row !== 0 && col !== 0) sys.G[row - 1][col - 1] += g;
  };
  const port = (a: NodeId, b: NodeId, ga: number, gb: number): void => {
    add(a, p1, ga);
    add(a, p2, -ga);
    add(a, s1, gb);
    add(a, s2, -gb);
    add(b, p1, -ga);
    add(b, p2, ga);
    add(b, s1, -gb);
    add(b, s2, gb);
  };
  port(p1, p2, md.g11, md.g12);
  port(s1, s2, md.g12, md.g22);
  stampCurrent(sys, p1, p2, md.h11 * prev[0] + md.h12 * prev[1]);
  stampCurrent(sys, s1, s2, md.h21 * prev[0] + md.h22 * prev[1]);
}
