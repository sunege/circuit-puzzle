import { GATE_OUT_OHMS, GATE_VDD, GATE_VTH, stampConductance, stampCurrent } from './stamps';
import type { StatefulModel } from './devices';
import type { ElementSpec, GateOp, NodeId } from './types';

export type GateSpec = Extract<ElementSpec, { kind: 'gate' }>;
export type GateState = 'low' | 'high';

/** 入力のビット(1 = 高い)から出力のビットを決める。 */
export function gateLogic(op: GateOp, bits: readonly boolean[]): boolean {
  switch (op) {
    case 'and':
      return bits.every((b) => b);
    case 'or':
      return bits.some((b) => b);
    case 'not':
      return !bits[0];
    case 'nand':
      return !bits.every((b) => b);
    case 'nor':
      return !bits.some((b) => b);
    case 'xor':
      return bits.filter((b) => b).length % 2 === 1;
  }
}

/** 入力の電圧から決まる出力の状態(入力の電圧 > GATE_VTH を 1 とする)。 */
export function gateTarget(el: GateSpec, v: (node: NodeId) => number): GateState {
  return gateLogic(
    el.op,
    el.inputs.map((n) => v(n) > GATE_VTH),
  )
    ? 'high'
    : 'low';
}

/** ゲートから out へ流れ出る電流 = (出力の目標 − v_out)/GATE_OUT_OHMS。 */
export function gateOutCurrent(el: GateSpec, state: GateState, v: (node: NodeId) => number): number {
  return ((state === 'high' ? GATE_VDD : 0) - v(el.out)) / GATE_OUT_OHMS;
}

/**
 * 論理ゲート(T116): 電源は内蔵(5 V)で、出力は GND に対して出す。入力に電流は流れない
 * (つないでいない入力は gmin で 0 V = 0)。
 * スタンプは out–GND に 1/10 Ω のコンダクタンスと、high なら GND → out に 5/10 A の電流源。
 * 1 回の反復で切り替えるのは 1 個だけ(NAND を 2 つ交差させたラッチが行き来しないように)。初期は low。
 * 切り替える順は、長く矛盾しているゲートが先、同じ長さなら素子の並び順(T338。ラッチをつないだ輪が並びによらず動く)。
 * 遅れはない。反転が奇数個の輪は収束せず、DeviceBank の警告(devices did not converge)になる。
 */
export const gateModel: StatefulModel<GateSpec, GateState> = {
  initial: 'low',
  flip: 'one',
  oldestFirst: true,
  stamp(sys, el, state) {
    stampConductance(sys, el.out, 0, 1 / GATE_OUT_OHMS);
    if (state === 'high') stampCurrent(sys, 0, el.out, GATE_VDD / GATE_OUT_OHMS);
  },
  next(el, _state, v) {
    return gateTarget(el, v);
  },
  terminalCurrents: {
    suffixes: ['out'],
    of(el, state, v) {
      return [gateOutCurrent(el, state, v)];
    },
  },
};
