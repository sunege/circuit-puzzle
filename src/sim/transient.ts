import { solveLinear } from './linalg';
import {
  AMMETER_RESISTANCE,
  SOURCE_RESISTANCE,
  createSystem,
  stampAmmeter,
  stampGmin,
  stampResistor,
  stampSource,
} from './stamps';
import type { ElementSpec, Netlist, NodeId, SimOptions, SimResult } from './types';

const DEFAULT_DT = 1e-3;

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
    switch (el.kind) {
      case 'resistor':
      case 'battery':
      case 'ammeter':
        break;
      default:
        throw new Error(`not implemented: ${el.kind}`);
    }
  }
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

  for (let n = 0; n <= steps; n++) {
    times[n] = n * dt;
    const sys = createSystem(nodeCount);
    stampGmin(sys);
    for (const el of elements) {
      if (el.kind === 'resistor') stampResistor(sys, el.a, el.b, el.ohms);
      else if (el.kind === 'battery') stampSource(sys, el.pos, el.neg, el.volts);
      else if (el.kind === 'ammeter') stampAmmeter(sys, el.a, el.b);
    }
    const x = sys.b.length > 0 ? solveLinear(sys.G, sys.b) : new Float64Array(0);
    const v = (node: NodeId): number => (node === 0 ? 0 : x[node - 1]);
    for (let k = 1; k < nodeCount; k++) voltages[k][n] = x[k - 1];

    for (const el of elements) {
      if (el.kind === 'battery') {
        currents[el.id][n] = (el.volts - (v(el.pos) - v(el.neg))) / SOURCE_RESISTANCE;
      } else if (el.kind === 'ammeter') {
        currents[el.id][n] = (v(el.a) - v(el.b)) / AMMETER_RESISTANCE;
      }
    }
  }

  return { times, voltages, currents, short: null, warnings: [] };
}
