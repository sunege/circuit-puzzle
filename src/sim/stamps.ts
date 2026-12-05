import type { NodeId } from './types';

/** 電池・交流電源の内部抵抗 [Ω] */
export const SOURCE_RESISTANCE = 0.1;
/** 電流計の抵抗 [Ω] */
export const AMMETER_RESISTANCE = 1e-3;
/** 全節点に接地へ付ける微小コンダクタンス [S] */
export const GMIN = 1e-12;

/**
 * 節点方程式 G v = b の組み立て先。
 * 節点 0(接地)は未知数に含めないので、節点 k は行・列 k-1 に対応する。
 */
export interface System {
  G: Float64Array[];
  b: Float64Array;
}

export function createSystem(nodeCount: number): System {
  const n = Math.max(nodeCount - 1, 0);
  return { G: Array.from({ length: n }, () => new Float64Array(n)), b: new Float64Array(n) };
}

/** a–b 間にコンダクタンス g を加える。 */
export function stampConductance(sys: System, a: NodeId, b: NodeId, g: number): void {
  if (a !== 0) sys.G[a - 1][a - 1] += g;
  if (b !== 0) sys.G[b - 1][b - 1] += g;
  if (a !== 0 && b !== 0) {
    sys.G[a - 1][b - 1] -= g;
    sys.G[b - 1][a - 1] -= g;
  }
}

/** 電流 amps を節点 from から引き出し、節点 to へ流し込む電流源(to 側の b に +、from 側に −)。 */
export function stampCurrent(sys: System, from: NodeId, to: NodeId, amps: number): void {
  if (to !== 0) sys.b[to - 1] += amps;
  if (from !== 0) sys.b[from - 1] -= amps;
}

/**
 * 電圧制御電流源: 電流 gm·(v_p − v_q) を節点 from から引き出し、節点 to へ流し込む。
 * 行列は非対称になる(solveLinear は部分ピボット付きのガウス消去なので解ける)。
 */
export function stampVccs(sys: System, from: NodeId, to: NodeId, p: NodeId, q: NodeId, gm: number): void {
  // 流し込む電流 I を左辺へ移す: 行 to に −gm·(v_p − v_q)、行 from に +gm·(v_p − v_q)
  const add = (row: NodeId, col: NodeId, g: number): void => {
    if (row !== 0 && col !== 0) sys.G[row - 1][col - 1] += g;
  };
  add(to, p, -gm);
  add(to, q, gm);
  add(from, p, gm);
  add(from, q, -gm);
}

/** すべての節点に gmin を付ける。 */
export function stampGmin(sys: System): void {
  for (let i = 0; i < sys.b.length; i++) sys.G[i][i] += GMIN;
}

export function stampResistor(sys: System, a: NodeId, b: NodeId, ohms: number): void {
  stampConductance(sys, a, b, 1 / ohms);
}

/** 起電力 volts と内部抵抗 r の直列 = 電流源 volts/r(neg→pos へ流し込む)と 1/r の並列。 */
export function stampSource(sys: System, pos: NodeId, neg: NodeId, volts: number): void {
  stampConductance(sys, pos, neg, 1 / SOURCE_RESISTANCE);
  stampCurrent(sys, neg, pos, volts / SOURCE_RESISTANCE);
}

export function stampAmmeter(sys: System, a: NodeId, b: NodeId): void {
  stampConductance(sys, a, b, 1 / AMMETER_RESISTANCE);
}

/** スイッチの抵抗 [Ω] */
export const SWITCH_CLOSED_OHMS = 1e-3;
export const SWITCH_OPEN_OHMS = 1e9;

/** 後退オイラーのコンデンサ: コンダクタンス C/Δt と、b→a へ流し込む電流源 (C/Δt)·v_prev。 */
export function stampCapacitor(sys: System, a: NodeId, b: NodeId, farads: number, dt: number, vPrev: number): void {
  const g = farads / dt;
  stampConductance(sys, a, b, g);
  stampCurrent(sys, b, a, g * vPrev);
}

/**
 * 後退オイラーのインダクタ: コンダクタンス Δt/L と、a→b へ流す電流源 i_prev(T44)。
 * 解いたあとの電流は inductorCurrent で出す。
 */
export function stampInductor(sys: System, a: NodeId, b: NodeId, henries: number, dt: number, iPrev: number): void {
  stampConductance(sys, a, b, dt / henries);
  stampCurrent(sys, a, b, iPrev);
}

/** インダクタの電流(a → b)。i_n = i_prev + (Δt/L)·(v_a − v_b)。 */
export function inductorCurrent(henries: number, dt: number, iPrev: number, vab: number): number {
  return iPrev + (dt / henries) * vab;
}

export function stampSwitch(sys: System, a: NodeId, b: NodeId, closed: boolean): void {
  stampResistor(sys, a, b, closed ? SWITCH_CLOSED_OHMS : SWITCH_OPEN_OHMS);
}

/** 切替スイッチ: common–a と common–b の 2 つのスイッチ。to の側が閉。 */
export function stampSpdt(sys: System, common: NodeId, a: NodeId, b: NodeId, to: 'a' | 'b'): void {
  stampSwitch(sys, common, a, to === 'a');
  stampSwitch(sys, common, b, to === 'b');
}

/** ダイオードの順方向電圧 [V] とオン抵抗 [Ω](区分線形モデル) */
export const DIODE_VF = 0.7;
export const DIODE_ON_OHMS = 10;

/** オンのときの電流(アノード → カソード向き)。オフなら 0。 */
export function diodeCurrent(vAnodeCathode: number, on: boolean): number {
  return on ? (vAnodeCathode - DIODE_VF) / DIODE_ON_OHMS : 0;
}

/**
 * 一定の降下 vf と抵抗 ohms の直列の枝: from → to へ i = (v_from − v_to − vf)/ohms を流す
 * (ノートン等価: コンダクタンス 1/ohms と、to → from 向きの電流源 vf/ohms)。
 * ダイオード・LED・ツェナー(順方向と降伏)の導通の状態に使う。
 */
export function stampDrop(sys: System, from: NodeId, to: NodeId, vf: number, ohms: number): void {
  stampConductance(sys, from, to, 1 / ohms);
  stampCurrent(sys, to, from, vf / ohms);
}

/**
 * ダイオード。オン: i = (v_ak − 0.7)/10 をノートン等価で書く
 * (コンダクタンス 0.1 S と、カソード → アノード向きの電流源 0.07 A)。オフ: 何も書かない(開放)。
 */
export function stampDiode(sys: System, anode: NodeId, cathode: NodeId, on: boolean): void {
  if (!on) return;
  stampDrop(sys, anode, cathode, DIODE_VF, DIODE_ON_OHMS);
}

/** LED の順方向電圧 [V] とオン抵抗 [Ω](T46) */
export const LED_VF = 2.0;
export const LED_ON_OHMS = 10;
/** ツェナーの降伏時の抵抗 [Ω](T46)。順方向はダイオードと同じ */
export const ZENER_BREAKDOWN_OHMS = 2;

/** トランジスタ(NPN)の電流増幅率と、飽和のときの C–E の降下 [V]・抵抗 [Ω](T47)。B–E はダイオードと同じ 0.7 V + 10 Ω */
export const NPN_BETA = 100;
export const NPN_VCE_SAT = 0.2;
export const NPN_SAT_OHMS = 1;

/** オペアンプ(T48)の利得・出力抵抗 [Ω]・飽和電圧 [V]。電源は内蔵とみなし、出力は GND に対して出す */
export const OPAMP_GAIN = 1e5;
export const OPAMP_OUT_OHMS = 1;
export const OPAMP_VSAT = 9;

/** FET(T101)のしきい値電圧 [V] と相互コンダクタンス [S]。lin のドレイン–ソースは 1/gm [Ω] */
export const MOS_VTH = 2;
export const MOS_GM = 1;

/** 論理ゲート(T116)の内蔵電源 [V]・入力のしきい値 [V]・出力抵抗 [Ω]。出力は GND に対して出す */
export const GATE_VDD = 5;
export const GATE_VTH = 2.5;
export const GATE_OUT_OHMS = 10;

/** 乗算器(T230)。OUT = X·Y/MULTIPLIER_SCALE_V、上限は ±OPAMP_VSAT、出力抵抗 MULTIPLIER_OUT_OHMS。出力は GND に対して出す */
export const MULTIPLIER_SCALE_V = 10;
export const MULTIPLIER_OUT_OHMS = 1;

/** 直前のステップの v_x・v_y から作る起電力(上限で切る) */
export function multiplierEmf(vx: number, vy: number): number {
  return Math.max(-OPAMP_VSAT, Math.min(OPAMP_VSAT, (vx * vy) / MULTIPLIER_SCALE_V));
}

/** 遅延の起電力: D ステップ前の入力電圧(上限で切る) */
export function delayEmf(vPast: number): number {
  return Math.max(-OPAMP_VSAT, Math.min(OPAMP_VSAT, vPast));
}

/** 乗算器の出力: out–GND に 1/MULTIPLIER_OUT_OHMS S と、GND → out に emf/ohms A。入力には何も書かない */
export function stampMultiplier(sys: System, out: NodeId, emf: number): void {
  stampConductance(sys, out, 0, 1 / MULTIPLIER_OUT_OHMS);
  stampCurrent(sys, 0, out, emf / MULTIPLIER_OUT_OHMS);
}
