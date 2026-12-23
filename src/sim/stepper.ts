import { KEYBOARD_GATE_OHMS, advanceKeyboard, createKeyboardState, stampKeyboard } from './keyboard';
import type { ForcedKey, KeyboardSpec, KeyboardState } from './keyboard';
import { DeviceBank, MAX_DEVICE_ITERATIONS } from './devices';
import { solveLinear } from './linalg';
import { noiseGauss, thermalSources } from './noise';
import { sameShape, validate } from './shape';
import { penAmps, stampPen } from './pen';
import { stampTracer, tracerAmps } from './tracer';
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

/** イベント時刻の判定の許容幅 [s] */
const EVENT_EPS = 1e-9;
/** ショートとみなす電源電流の絶対値 [A] */
const SHORT_AMPS = 1;
/** 火花とみなす節点電圧の絶対値 [V] */
export const SPARK_VOLTS = 1000;

export interface StepperOptions {
  dt: number;
  thermalNoise?: SimOptions['thermalNoise'];
}

/** 状態を持ったまま 1 刻みずつ進めるシミュレータ(T281)。`simulate` はこの上で全ステップを回すだけ。 */
export interface Stepper {
  readonly dt: number;
  /** 次に解くステップの番号(作った直後は 0)。直近に解いた時刻は (n − 1)·dt */
  readonly n: number;
  /** 1 刻み解く */
  step(): void;
  /** 直近に解いた節点の電圧(0 = 接地は 0)。step の前は 0 */
  voltage(node: NodeId): number;
  /** 直近に解いた電流(キーは SimResult.currents と同じ)。ない id は 0 */
  current(id: string): number;
  /** 電流のキーの一覧(SimResult.currents のキーと同じ並び) */
  readonly currentIds: readonly string[];
  /** スイッチを今から開け閉めする(次の step から効く。events より優先し、以後その素子の events は見ない) */
  setSwitch(id: string, closed: boolean): void;
  /** 鍵盤を今から押す(hz)・離す(null)。次の step から効き、以後その素子の notes は見ない。離しても高さは残る */
  setKey(id: string, hz: number | null): void;
  /** 形が同じなら数値だけ差し替えて true。違えば何もせず false(形の決まりは shape.ts の sameShape) */
  update(netlist: Netlist): boolean;
  readonly short: SimResult['short'];
  readonly spark: SimResult['spark'];
  readonly warnings: readonly string[];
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

const eventClosed = (events: SwitchEvent[], t: number): boolean => stateAt(events, t, false, (e) => e.closed);
const spdtTo = (events: SpdtEvent[], t: number): 'a' | 'b' => stateAt<SpdtEvent, 'a' | 'b'>(events, t, 'a', (e) => e.to);

function emf(el: ElementSpec, t: number): number {
  if (el.kind === 'battery') return el.volts;
  if (el.kind === 'acSource') return sourceEmf(el, t);
  return 0;
}

const EMPTY = new Float64Array(0);

export function createStepper(netlist: Netlist, options: StepperOptions): Stepper {
  validate(netlist);
  const { dt } = options;
  const { nodeCount } = netlist;
  let elements = netlist.elements;

  // 電流の置き場。キーごとに添字(slot)を決めておく。素子 j の電流は slot1[j]・slot2[j](ないものは −1)
  const ids: string[] = [];
  const slotOf = new Map<string, number>();
  const addSlot = (id: string): number => {
    let s = slotOf.get(id);
    if (s === undefined) {
      s = ids.length;
      ids.push(id);
      slotOf.set(id, s);
    }
    return s;
  };
  const slot1 = new Int32Array(elements.length).fill(-1);
  const slot2 = new Int32Array(elements.length).fill(-1);
  elements.forEach((el, j) => {
    if (el.kind === 'battery' || el.kind === 'acSource' || el.kind === 'ammeter' || el.kind === 'inductor') {
      slot1[j] = addSlot(el.id);
    } else if (el.kind === 'resistor' || el.kind === 'capacitor' || el.kind === 'switch') {
      slot1[j] = addSlot(el.id); // T65: 配線ごとの電流の計算用(a → b)
    } else if (el.kind === 'spdt') {
      slot1[j] = addSlot(`${el.id}:a`); // common → a
      slot2[j] = addSlot(`${el.id}:b`); // common → b
    } else if (el.kind === 'multiplier' || el.kind === 'delay') {
      slot1[j] = addSlot(`${el.id}:out`);
    } else if (el.kind === 'keyboard') {
      slot1[j] = addSlot(`${el.id}:out`);
      slot2[j] = addSlot(`${el.id}:gate`);
    } else if (el.kind === 'tracer') {
      slot1[j] = addSlot(`${el.id}:i`);
    } else if (el.kind === 'pen') {
      slot1[j] = addSlot(`${el.id}:x`);
      slot2[j] = addSlot(`${el.id}:y`);
    } else if (el.kind === 'transformer') {
      slot1[j] = addSlot(`${el.id}:p`);
      slot2[j] = addSlot(`${el.id}:s`);
    }
  });
  // 熱雑音(T139): 抵抗ごとの列と強さ。添字は elements の並び。強さは作ったときの抵抗値のまま(update で作り直さない)
  const thermal = thermalSources(elements, options.thermalNoise, dt);
  const thermalAmps = new Float64Array(elements.length);
  // コンデンサの直前の両端電圧(a − b)。n = 0 の直前は 0 V
  const capVoltage = new Map<string, number>();
  // インダクタの直前の電流(a → b)。n = 0 の直前は 0 A
  const indCurrent = new Map<string, number>();
  // トランス(T188): Γ・H は素子ごとに 1 回だけ計算(ratio を差し替えたら作り直す)。直前の電流 (i1, i2) は n = 0 の直前が 0 A
  const xfModel = new Map<string, TransformerModel>();
  const xfCurrent = new Map<string, [number, number]>();
  for (const el of elements) if (el.kind === 'transformer') xfModel.set(el.id, transformerModel(el.ratio, dt));
  // 乗算器(T230): 次のステップの起電力(直前の v_x·v_y/10)。n = 0 は 0 V
  const mulEmf = new Map<string, number>();
  // 遅延(T246): 長さ D の輪のバッファ(初めは 0)。D = max(1, round(τ/dt))
  const delayBuf = new Map<string, Float64Array>();
  for (const el of elements) if (el.kind === 'delay') delayBuf.set(el.id, new Float64Array(Math.max(1, Math.round(el.seconds / dt))));
  // 鍵盤(T282): 位相・直前の高さ・今のステップの起電力。setKey で決めた鍵は forcedKey(notes より優先)
  const kbState = new Map<string, KeyboardState>();
  const forcedKey = new Map<string, ForcedKey>();
  const lastKey = new Map<string, ForcedKey>();
  for (const el of elements) if (el.kind === 'keyboard') kbState.set(el.id, createKeyboardState(el));
  // 状態を持つ素子(ダイオードなど)。状態はステップ間で引き継ぐ
  const devices = new DeviceBank(elements);
  for (const id of devices.currentIds()) addSlot(id);
  const curVals = new Float64Array(ids.length);
  // setSwitch で決めたスイッチの状態(events より優先)
  const forced = new Map<string, boolean>();
  const warnings: string[] = [];
  let deviceWarned = false;
  let short: SimResult['short'] = null;
  let spark: SimResult['spark'] = null;
  let n = 0;
  // 直近に解いた節点電圧(節点 k は x[k − 1])。step の前は 0
  let x: Float64Array = new Float64Array(Math.max(0, nodeCount - 1));
  const v = (node: NodeId): number => (node === 0 ? 0 : x[node - 1]);

  const closedAt = (el: Extract<ElementSpec, { kind: 'switch' }>, t: number): boolean => {
    if (forced.size > 0) {
      const f = forced.get(el.id);
      if (f !== undefined) return f;
    }
    return eventClosed(el.events, t);
  };

  function step(): void {
    const t = n * dt;
    devices.beginStep();
    for (const el of elements) {
      if (el.kind === 'keyboard') lastKey.set(el.id, advanceKeyboard(el, kbState.get(el.id) as KeyboardState, n, dt, forcedKey.get(el.id)));
    }
    for (const th of thermal) thermalAmps[th.index] = th.sigma * noiseGauss(th.stream, n);
    // 一度収束しなかった回路(決まらない輪)は、毎ステップ長く回らないように元の上限へ戻す
    const maxIterations = deviceWarned ? MAX_DEVICE_ITERATIONS : devices.maxIterations;
    for (let iter = 0; iter < maxIterations; iter++) {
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
            stampSwitch(sys, el.a, el.b, closedAt(el, t));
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
          case 'keyboard':
            stampKeyboard(sys, el.out, el.gate, el.com, kbState.get(el.id) as KeyboardState);
            break;
          case 'tracer':
            stampTracer(sys, el, t);
            break;
          case 'pen':
            stampPen(sys, el, t);
            break;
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
      x = sys.b.length > 0 ? solveLinear(sys.G, sys.b) : EMPTY;
      // 状態を切り替える。変化がなければ収束
      const changes = devices.size > 0 ? devices.propose(v) : [];
      if (changes.length === 0) break;
      if (iter === maxIterations - 1) {
        // 収束しなかった: 最後に解いた状態のまま進む
        if (!deviceWarned) warnings.push(`devices did not converge at t=${t}`);
        deviceWarned = true;
        break;
      }
      devices.apply(changes);
    }
    for (let k = 1; k < nodeCount; k++) {
      if (spark === null && Math.abs(x[k - 1]) > SPARK_VOLTS) spark = { t, volts: Math.abs(x[k - 1]) };
    }

    for (const [id, amps] of devices.currents(v)) curVals[slotOf.get(id) as number] = amps;
    for (let j = 0; j < elements.length; j++) {
      const el = elements[j];
      if (el.kind === 'battery' || el.kind === 'acSource') {
        const amps = (emf(el, t) - (v(el.pos) - v(el.neg))) / SOURCE_RESISTANCE;
        curVals[slot1[j]] = amps;
        if (short === null && Math.abs(amps) > SHORT_AMPS) short = { t, elementId: el.id, amps: Math.abs(amps) };
      } else if (el.kind === 'keyboard') {
        const st = kbState.get(el.id) as KeyboardState;
        const amps = (st.emf - (v(el.out) - v(el.com))) / SOURCE_RESISTANCE;
        curVals[slot1[j]] = amps;
        curVals[slot2[j]] = (st.gateEmf - (v(el.gate) - v(el.com))) / KEYBOARD_GATE_OHMS;
        if (short === null && Math.abs(amps) > SHORT_AMPS) short = { t, elementId: el.id, amps: Math.abs(amps) };
      } else if (el.kind === 'tracer') {
        curVals[slot1[j]] = tracerAmps(el, t, v(el.plus));
      } else if (el.kind === 'pen') {
        const [ax, ay] = penAmps(el, t, v(el.x), v(el.y));
        curVals[slot1[j]] = ax;
        curVals[slot2[j]] = ay;
        if (short === null && Math.max(Math.abs(ax), Math.abs(ay)) > SHORT_AMPS) short = { t, elementId: el.id, amps: Math.max(Math.abs(ax), Math.abs(ay)) };
      } else if (el.kind === 'ammeter') {
        curVals[slot1[j]] = (v(el.a) - v(el.b)) / AMMETER_RESISTANCE;
      } else if (el.kind === 'resistor') {
        curVals[slot1[j]] = (v(el.a) - v(el.b)) / el.ohms + thermalAmps[j];
      } else if (el.kind === 'switch') {
        const ohms = closedAt(el, t) ? SWITCH_CLOSED_OHMS : SWITCH_OPEN_OHMS;
        curVals[slot1[j]] = (v(el.a) - v(el.b)) / ohms;
      } else if (el.kind === 'spdt') {
        const to = spdtTo(el.events, t);
        curVals[slot1[j]] = (v(el.common) - v(el.a)) / (to === 'a' ? SWITCH_CLOSED_OHMS : SWITCH_OPEN_OHMS);
        curVals[slot2[j]] = (v(el.common) - v(el.b)) / (to === 'b' ? SWITCH_CLOSED_OHMS : SWITCH_OPEN_OHMS);
      } else if (el.kind === 'capacitor') {
        const vab = v(el.a) - v(el.b);
        // 後退オイラーと同じ式 C·(v_n − v_{n−1})/Δt(n = 0 の直前は 0 V)
        curVals[slot1[j]] = (el.farads * (vab - (capVoltage.get(el.id) ?? 0))) / dt;
        capVoltage.set(el.id, vab);
      } else if (el.kind === 'transformer') {
        const i = transformerCurrents(xfModel.get(el.id) as TransformerModel, xfCurrent.get(el.id) ?? [0, 0], v(el.p1) - v(el.p2), v(el.s1) - v(el.s2));
        xfCurrent.set(el.id, i);
        curVals[slot1[j]] = i[0];
        curVals[slot2[j]] = i[1];
      } else if (el.kind === 'multiplier') {
        curVals[slot1[j]] = ((mulEmf.get(el.id) ?? 0) - v(el.out)) / MULTIPLIER_OUT_OHMS;
        mulEmf.set(el.id, multiplierEmf(v(el.x), v(el.y)));
      } else if (el.kind === 'delay') {
        const buf = delayBuf.get(el.id) as Float64Array;
        curVals[slot1[j]] = (delayEmf(buf[n % buf.length]) - v(el.out)) / MULTIPLIER_OUT_OHMS;
        buf[n % buf.length] = v(el.inp);
      } else if (el.kind === 'inductor') {
        const amps = inductorCurrent(el.henries, dt, indCurrent.get(el.id) ?? 0, v(el.a) - v(el.b));
        indCurrent.set(el.id, amps);
        curVals[slot1[j]] = amps;
      }
    }
    n++;
  }

  function update(next: Netlist): boolean {
    if (!sameShape({ nodeCount, elements }, next)) return false;
    // 値だけ差し替える。コンデンサ・インダクタ・トランス・乗算器・遅延・素子の状態はそのまま引き継ぐ
    next.elements.forEach((el, j) => {
      const old = elements[j];
      if (el.kind === 'transformer' && old.kind === 'transformer' && old.ratio !== el.ratio) xfModel.set(el.id, transformerModel(el.ratio, dt));
    });
    elements = next.elements;
    devices.replaceElements(elements);
    return true;
  }

  return {
    dt,
    get n() {
      return n;
    },
    step,
    voltage: v,
    current(id: string): number {
      const s = slotOf.get(id);
      return s === undefined ? 0 : curVals[s];
    },
    currentIds: ids,
    setSwitch(id: string, closed: boolean): void {
      forced.set(id, closed);
    },
    setKey(id: string, hz: number | null): void {
      // 離すときの高さは、直前のステップで効いていた高さ(まだ step していなければ素子の hz)
      const base = lastKey.get(id)?.hz ?? (elements.find((e): e is KeyboardSpec => e.kind === 'keyboard' && e.id === id)?.hz ?? 0);
      forcedKey.set(id, hz === null ? { pressed: false, hz: base } : { pressed: true, hz });
    },
    update,
    get short() {
      return short;
    },
    get spark() {
      return spark;
    },
    warnings,
  };
}
