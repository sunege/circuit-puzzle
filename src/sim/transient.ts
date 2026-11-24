import { solveLinear } from './linalg';
import {
  AMMETER_RESISTANCE,
  SOURCE_RESISTANCE,
  DIODE_VF,
  createSystem,
  diodeCurrent,
  stampAmmeter,
  stampCapacitor,
  stampDiode,
  stampGmin,
  stampResistor,
  stampSource,
  stampSpdt,
  stampSwitch,
} from './stamps';
import type { ElementSpec, Netlist, NodeId, SimOptions, SimResult, SpdtEvent, SwitchEvent } from './types';

const DEFAULT_DT = 1e-3;
/** ダイオードの状態反復の最大回数 */
const MAX_DIODE_ITERATIONS = 10;
/** イベント時刻の判定の許容幅 [s] */
const EVENT_EPS = 1e-9;
/** ショートとみなす電源電流の絶対値 [A] */
const SHORT_AMPS = 1;

function terminals(el: ElementSpec): NodeId[] {
  switch (el.kind) {
    case 'resistor':
    case 'capacitor':
    case 'switch':
    case 'ammeter':
      return [el.a, el.b];
    case 'battery':
    case 'acSource':
      return [el.pos, el.neg];
    case 'spdt':
      return [el.common, el.a, el.b];
    case 'diode':
      return [el.anode, el.cathode];
  }
}

function validate(netlist: Netlist): void {
  for (const el of netlist.elements) {
    for (const node of terminals(el)) {
      if (!Number.isInteger(node) || node < 0 || node >= netlist.nodeCount) {
        throw new Error(`node ${node} of element ${el.id} is out of range (nodeCount = ${netlist.nodeCount})`);
      }
    }
  }
}

/** 時刻 t までに適用されるイベントを時刻順に当てはめた最終状態。なければ initial。 */
function stateAt<E extends { t: number }, S>(events: E[], t: number, initial: S, pick: (e: E) => S): S {
  let state = initial;
  let last = -Infinity;
  for (const e of events) {
    if (e.t <= t + EVENT_EPS && e.t >= last) {
      state = pick(e);
      last = e.t;
    }
  }
  return state;
}

const switchClosed = (events: SwitchEvent[], t: number): boolean => stateAt(events, t, false, (e) => e.closed);
const spdtTo = (events: SpdtEvent[], t: number): 'a' | 'b' => stateAt<SpdtEvent, 'a' | 'b'>(events, t, 'a', (e) => e.to);

function emf(el: ElementSpec, t: number): number {
  if (el.kind === 'battery') return el.volts;
  if (el.kind === 'acSource') return el.amplitude * Math.sin(2 * Math.PI * el.hz * t);
  return 0;
}

export function simulate(netlist: Netlist, options: SimOptions): SimResult {
  validate(netlist);
  const dt = options.dt ?? DEFAULT_DT;
  const steps = Math.round(options.duration / dt);
  const { nodeCount, elements } = netlist;

  const times = new Float64Array(steps + 1);
  const voltages: Float64Array[] = Array.from({ length: nodeCount }, () => new Float64Array(steps + 1));
  const currents: Record<string, Float64Array> = {};
  for (const el of elements) {
    if (el.kind === 'battery' || el.kind === 'acSource' || el.kind === 'ammeter') {
      currents[el.id] = new Float64Array(steps + 1);
    }
  }
  // コンデンサの直前の両端電圧(a − b)。n = 0 の直前は 0 V
  const capVoltage = new Map<string, number>();
  // ダイオードのオン/オフ(初期はオフ)。ステップ間で引き継ぐ
  const diodeOn = new Map<string, boolean>();
  const warnings: string[] = [];
  let diodeWarned = false;
  let short: SimResult['short'] = null;

  for (let n = 0; n <= steps; n++) {
    const t = n * dt;
    times[n] = t;
    let x: Float64Array = new Float64Array(0);
    for (let iter = 0; iter < MAX_DIODE_ITERATIONS; iter++) {
      const sys = createSystem(nodeCount);
      stampGmin(sys);
      for (const el of elements) {
        switch (el.kind) {
          case 'resistor':
            stampResistor(sys, el.a, el.b, el.ohms);
            break;
          case 'battery':
          case 'acSource':
            stampSource(sys, el.pos, el.neg, emf(el, t));
            break;
          case 'capacitor':
            stampCapacitor(sys, el.a, el.b, el.farads, dt, capVoltage.get(el.id) ?? 0);
            break;
          case 'switch':
            stampSwitch(sys, el.a, el.b, switchClosed(el.events, t));
            break;
          case 'spdt':
            stampSpdt(sys, el.common, el.a, el.b, spdtTo(el.events, t));
            break;
          case 'ammeter':
            stampAmmeter(sys, el.a, el.b);
            break;
          case 'diode':
            stampDiode(sys, el.anode, el.cathode, diodeOn.get(el.id) ?? false);
            break;
        }
      }
      x = sys.b.length > 0 ? solveLinear(sys.G, sys.b) : new Float64Array(0);
      const vNode = (node: NodeId): number => (node === 0 ? 0 : x[node - 1]);
      // 状態を切り替える。変化がなければ収束
      const flips: string[] = [];
      for (const el of elements) {
        if (el.kind !== 'diode') continue;
        const on = diodeOn.get(el.id) ?? false;
        const vak = vNode(el.anode) - vNode(el.cathode);
        if (on ? diodeCurrent(vak, true) < 0 : vak > DIODE_VF) flips.push(el.id);
      }
      if (flips.length === 0) break;
      if (iter === MAX_DIODE_ITERATIONS - 1) {
        // 収束しなかった: 最後に解いた状態のまま進む
        if (!diodeWarned) warnings.push(`diode did not converge at t=${t}`);
        diodeWarned = true;
        break;
      }
      for (const id of flips) diodeOn.set(id, !(diodeOn.get(id) ?? false));
    }
    const v = (node: NodeId): number => (node === 0 ? 0 : x[node - 1]);
    for (let k = 1; k < nodeCount; k++) voltages[k][n] = x[k - 1];

    for (const el of elements) {
      if (el.kind === 'battery' || el.kind === 'acSource') {
        const amps = (emf(el, t) - (v(el.pos) - v(el.neg))) / SOURCE_RESISTANCE;
        currents[el.id][n] = amps;
        if (short === null && Math.abs(amps) > SHORT_AMPS) short = { t, elementId: el.id, amps: Math.abs(amps) };
      } else if (el.kind === 'ammeter') {
        currents[el.id][n] = (v(el.a) - v(el.b)) / AMMETER_RESISTANCE;
      } else if (el.kind === 'capacitor') {
        capVoltage.set(el.id, v(el.a) - v(el.b));
      }
    }
  }

  return { times, voltages, currents, short, warnings };
}
