import type { ElementSpec, Netlist, NodeId } from './types';

/** 素子の端子の節点(並びは型の定義順。論理ゲートは入力 → 出力) */
export function terminals(el: ElementSpec): NodeId[] {
  switch (el.kind) {
    case 'resistor':
    case 'capacitor':
    case 'inductor':
    case 'switch':
    case 'ammeter':
      return [el.a, el.b];
    case 'battery':
    case 'acSource':
      return [el.pos, el.neg];
    case 'spdt':
      return [el.common, el.a, el.b];
    case 'transformer':
      return [el.p1, el.p2, el.s1, el.s2];
    case 'diode':
    case 'led':
    case 'zener':
      return [el.anode, el.cathode];
    case 'npn':
    case 'pnp':
      return [el.base, el.collector, el.emitter];
    case 'nmos':
    case 'pmos':
      return [el.gate, el.drain, el.source];
    case 'opamp':
      return [el.plus, el.minus, el.out];
    case 'multiplier':
      return [el.x, el.y, el.out];
    case 'delay':
      return [el.inp, el.out];
    case 'keyboard':
      return [el.out, el.gate, el.com];
    case 'tracer':
      return [el.plus, el.step];
    case 'pen':
      return [el.x, el.y];
    case 'gate':
      return [...el.inputs, el.out];
  }
}

export function validate(netlist: Netlist): void {
  for (const el of netlist.elements) {
    for (const node of terminals(el)) {
      if (!Number.isInteger(node) || node < 0 || node >= netlist.nodeCount) {
        throw new Error(`node ${node} of element ${el.id} is out of range (nodeCount = ${netlist.nodeCount})`);
      }
    }
  }
}

/**
 * 状態を保ったまま値だけ差し替えられる形か(T281)。
 * 節点の数・素子の並び・id・種類・端子の節点(論理ゲートは種類 `op` も)が同じで、遅延の長さも同じこと。
 * 遅延の長さが違うと輪のバッファの長さが変わるので、形が違うものとして扱う。
 */
export function sameShape(a: Netlist, b: Netlist): boolean {
  if (a.nodeCount !== b.nodeCount || a.elements.length !== b.elements.length) return false;
  for (let j = 0; j < a.elements.length; j++) {
    const x = a.elements[j];
    const y = b.elements[j];
    if (x.id !== y.id || x.kind !== y.kind) return false;
    const tx = terminals(x);
    const ty = terminals(y);
    if (tx.length !== ty.length || tx.some((node, i) => node !== ty[i])) return false;
    if (x.kind === 'gate' && y.kind === 'gate' && x.op !== y.op) return false;
    if (x.kind === 'delay' && y.kind === 'delay' && x.seconds !== y.seconds) return false;
  }
  return true;
}
