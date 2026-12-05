import { DeviceBank, MAX_DEVICE_ITERATIONS } from './devices';
import { solveLinear } from './linalg';
import { noiseGauss, thermalSources } from './noise';
import { sourceEmf } from './source';
import { stampTransformer, transformerCurrents, transformerModel } from './transformer';
import type { TransformerModel } from './transformer';
import {
  AMMETER_RESISTANCE,
  MULTIPLIER_OUT_OHMS,
  SOURCE_RESISTANCE,
  SWITCH_CLOSED_OHMS,
  SWITCH_OPEN_OHMS,
  createSystem,
  delayEmf,
  multiplierEmf,
  stampAmmeter,
  stampCapacitor,
  stampCurrent,
  stampGmin,
  stampInductor,
  stampMultiplier,
  inductorCurrent,
  stampResistor,
  stampSource,
  stampSpdt,
  stampSwitch,
} from './stamps';
import type { ElementSpec, Netlist, NodeId, SimOptions, SimResult, SpdtEvent, SwitchEvent } from './types';

const DEFAULT_DT = 1e-3;
/** イベント時刻の判定の許容幅 [s] */
const EVENT_EPS = 1e-9;
/** ショートとみなす電源電流の絶対値 [A] */
const SHORT_AMPS = 1;
/** 火花とみなす節点電圧の絶対値 [V] */
const SPARK_VOLTS = 1000;

function terminals(el: ElementSpec): NodeId[] {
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
    case 'gate':
      return [...el.inputs, el.out];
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
  if (el.kind === 'acSource') return sourceEmf(el, t);
  return 0;
}

export function simulate(netlist: Netlist, options: SimOptions): SimResult {
  validate(netlist);
  const dt = options.dt ?? DEFAULT_DT;
  const steps = Math.round(options.duration / dt);
  const { nodeCount, elements } = netlist;

  // 記録するのは n0 以降のステップだけ(T129。recordFromS)。計算は 0 から全ステップ
  const n0 = options.recordFromS === undefined ? 0 : Math.min(steps + 1, Math.max(0, Math.ceil((options.recordFromS - dt / 2) / dt - 1e-9)));
  const len = steps + 1 - n0;
  const times = new Float64Array(len);
  const voltages: Float64Array[] = Array.from({ length: nodeCount }, () => new Float64Array(len));
  const currents: Record<string, Float64Array> = {};
  for (const el of elements) {
    if (el.kind === 'battery' || el.kind === 'acSource' || el.kind === 'ammeter' || el.kind === 'inductor') {
      currents[el.id] = new Float64Array(len);
    } else if (el.kind === 'resistor' || el.kind === 'capacitor' || el.kind === 'switch') {
      currents[el.id] = new Float64Array(len); // T65: 配線ごとの電流の計算用(a → b)
    } else if (el.kind === 'spdt') {
      currents[`${el.id}:a`] = new Float64Array(len); // common → a
      currents[`${el.id}:b`] = new Float64Array(len); // common → b
    } else if (el.kind === 'multiplier' || el.kind === 'delay') {
      currents[`${el.id}:out`] = new Float64Array(len);
    } else if (el.kind === 'transformer') {
      currents[`${el.id}:p`] = new Float64Array(len);
      currents[`${el.id}:s`] = new Float64Array(len);
    }
  }
  // 熱雑音(T139): 抵抗ごとの列と強さ。添字は elements の並び
  const thermal = thermalSources(elements, options.thermalNoise, dt);
  const thermalAmps = new Float64Array(elements.length);
  // コンデンサの直前の両端電圧(a − b)。n = 0 の直前は 0 V
  const capVoltage = new Map<string, number>();
  // インダクタの直前の電流(a → b)。n = 0 の直前は 0 A
  const indCurrent = new Map<string, number>();
  // トランス(T188): Γ・H は素子ごとに 1 回だけ計算。直前の電流 (i1, i2) は n = 0 の直前が 0 A
  const xfModel = new Map<string, TransformerModel>();
  const xfCurrent = new Map<string, [number, number]>();
  for (const el of elements) if (el.kind === 'transformer') xfModel.set(el.id, transformerModel(el.ratio, dt));
  // 乗算器(T230): 次のステップの起電力(直前の v_x·v_y/10)。n = 0 は 0 V
  const mulEmf = new Map<string, number>();
  // 遅延(T246): 長さ D の輪のバッファ(初めは 0)。D = max(1, round(τ/dt))
  const delayBuf = new Map<string, Float64Array>();
  for (const el of elements) if (el.kind === 'delay') delayBuf.set(el.id, new Float64Array(Math.max(1, Math.round(el.seconds / dt))));
  // 状態を持つ素子(ダイオードなど)。状態はステップ間で引き継ぐ
  const devices = new DeviceBank(elements);
  for (const id of devices.currentIds()) currents[id] = new Float64Array(len);
  const warnings: string[] = [];
  let deviceWarned = false;
  let short: SimResult['short'] = null;
  let spark: SimResult['spark'] = null;

  for (let n = 0; n <= steps; n++) {
    const t = n * dt;
    const r = n - n0; // 記録の配列の添字。負(記録前)への書き込みは型付き配列では無視される
    if (r >= 0) times[r] = t;
    let x: Float64Array = new Float64Array(0);
    devices.beginStep();
    for (const th of thermal) thermalAmps[th.index] = th.sigma * noiseGauss(th.stream, n);
    for (let iter = 0; iter < MAX_DEVICE_ITERATIONS; iter++) {
      const sys = createSystem(nodeCount);
      stampGmin(sys);
      for (let j = 0; j < elements.length; j++) {
        const el = elements[j];
        switch (el.kind) {
          case 'resistor':
            stampResistor(sys, el.a, el.b, el.ohms);
            if (thermal.length > 0 && thermalAmps[j] !== 0) stampCurrent(sys, el.a, el.b, thermalAmps[j]);
            break;
          case 'battery':
          case 'acSource':
            stampSource(sys, el.pos, el.neg, emf(el, t));
            break;
          case 'capacitor':
            stampCapacitor(sys, el.a, el.b, el.farads, dt, capVoltage.get(el.id) ?? 0);
            break;
          case 'inductor':
            stampInductor(sys, el.a, el.b, el.henries, dt, indCurrent.get(el.id) ?? 0);
            break;
          case 'transformer':
            stampTransformer(sys, el.p1, el.p2, el.s1, el.s2, xfModel.get(el.id) as TransformerModel, xfCurrent.get(el.id) ?? [0, 0]);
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
          case 'multiplier':
            stampMultiplier(sys, el.out, mulEmf.get(el.id) ?? 0);
            break;
          case 'delay': {
            const buf = delayBuf.get(el.id) as Float64Array;
            stampMultiplier(sys, el.out, delayEmf(buf[n % buf.length]));
            break;
          }
          case 'diode':
          case 'led':
          case 'zener':
          case 'npn':
          case 'pnp':
          case 'nmos':
          case 'pmos':
          case 'opamp':
          case 'gate':
            break; // devices.stamp で書く
        }
      }
      devices.stamp(sys);
      x = sys.b.length > 0 ? solveLinear(sys.G, sys.b) : new Float64Array(0);
      const vNode = (node: NodeId): number => (node === 0 ? 0 : x[node - 1]);
      // 状態を切り替える。変化がなければ収束
      const changes = devices.size > 0 ? devices.propose(vNode) : [];
      if (changes.length === 0) break;
      if (iter === MAX_DEVICE_ITERATIONS - 1) {
        // 収束しなかった: 最後に解いた状態のまま進む
        if (!deviceWarned) warnings.push(`devices did not converge at t=${t}`);
        deviceWarned = true;
        break;
      }
      devices.apply(changes);
    }
    const v = (node: NodeId): number => (node === 0 ? 0 : x[node - 1]);
    for (let k = 1; k < nodeCount; k++) {
      voltages[k][r] = x[k - 1];
      if (spark === null && Math.abs(x[k - 1]) > SPARK_VOLTS) spark = { t, volts: Math.abs(x[k - 1]) };
    }

    for (const [id, amps] of devices.currents(v)) currents[id][r] = amps;
    for (let j = 0; j < elements.length; j++) {
      const el = elements[j];
      if (el.kind === 'battery' || el.kind === 'acSource') {
        const amps = (emf(el, t) - (v(el.pos) - v(el.neg))) / SOURCE_RESISTANCE;
        currents[el.id][r] = amps;
        if (short === null && Math.abs(amps) > SHORT_AMPS) short = { t, elementId: el.id, amps: Math.abs(amps) };
      } else if (el.kind === 'ammeter') {
        currents[el.id][r] = (v(el.a) - v(el.b)) / AMMETER_RESISTANCE;
      } else if (el.kind === 'resistor') {
        currents[el.id][r] = (v(el.a) - v(el.b)) / el.ohms + thermalAmps[j];
      } else if (el.kind === 'switch') {
        const ohms = switchClosed(el.events, t) ? SWITCH_CLOSED_OHMS : SWITCH_OPEN_OHMS;
        currents[el.id][r] = (v(el.a) - v(el.b)) / ohms;
      } else if (el.kind === 'spdt') {
        const to = spdtTo(el.events, t);
        currents[`${el.id}:a`][r] = (v(el.common) - v(el.a)) / (to === 'a' ? SWITCH_CLOSED_OHMS : SWITCH_OPEN_OHMS);
        currents[`${el.id}:b`][r] = (v(el.common) - v(el.b)) / (to === 'b' ? SWITCH_CLOSED_OHMS : SWITCH_OPEN_OHMS);
      } else if (el.kind === 'capacitor') {
        const vab = v(el.a) - v(el.b);
        // 後退オイラーと同じ式 C·(v_n − v_{n−1})/Δt(n = 0 の直前は 0 V)
        currents[el.id][r] = (el.farads * (vab - (capVoltage.get(el.id) ?? 0))) / dt;
        capVoltage.set(el.id, vab);
      } else if (el.kind === 'transformer') {
        const i = transformerCurrents(xfModel.get(el.id) as TransformerModel, xfCurrent.get(el.id) ?? [0, 0], v(el.p1) - v(el.p2), v(el.s1) - v(el.s2));
        xfCurrent.set(el.id, i);
        currents[`${el.id}:p`][r] = i[0];
        currents[`${el.id}:s`][r] = i[1];
      } else if (el.kind === 'multiplier') {
        currents[`${el.id}:out`][r] = ((mulEmf.get(el.id) ?? 0) - v(el.out)) / MULTIPLIER_OUT_OHMS;
        mulEmf.set(el.id, multiplierEmf(v(el.x), v(el.y)));
      } else if (el.kind === 'delay') {
        const buf = delayBuf.get(el.id) as Float64Array;
        currents[`${el.id}:out`][r] = (delayEmf(buf[n % buf.length]) - v(el.out)) / MULTIPLIER_OUT_OHMS;
        buf[n % buf.length] = v(el.inp);
      } else if (el.kind === 'inductor') {
        const amps = inductorCurrent(el.henries, dt, indCurrent.get(el.id) ?? 0, v(el.a) - v(el.b));
        indCurrent.set(el.id, amps);
        currents[el.id][r] = amps;
      }
    }
  }

  return { times, voltages, currents, short, spark, warnings };
}
