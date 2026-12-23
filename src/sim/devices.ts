import {
  DIODE_ON_OHMS,
  DIODE_VF,
  LED_ON_OHMS,
  LED_VF,
  NPN_BETA,
  NPN_SAT_OHMS,
  NPN_VCE_SAT,
  OPAMP_GAIN,
  OPAMP_OUT_OHMS,
  OPAMP_VSAT,
  ZENER_BREAKDOWN_OHMS,
  diodeCurrent,
  stampCurrent,
  stampDiode,
  stampDrop,
  stampConductance,
  stampVccs,
} from './stamps';
import type { System } from './stamps';
import { gateModel } from './gate';
import { mosModel } from './mos';
import { pnpModel } from './pnp';
import type { ElementSpec, NodeId } from './types';

/** 1 ステップの中で、状態を持つ素子を切り替えて解き直す回数の上限 */
export const MAX_DEVICE_ITERATIONS = 40;
/**
 * 論理ゲートは 1 回の反復で 1 個しか切り替わらないので、上限をゲート 1 個あたりこの回数まで広げる(少なくとも MAX_DEVICE_ITERATIONS。T382)。
 * 実測で要るのは多くてゲートの数の 1.72 倍(4 けたの足し算器の電源投入)。
 */
export const ITERATIONS_PER_GATE = 3;

/** 線形の解を「あり得ない」とみなす、±OPAMP_VSAT からの超え幅 [V](T309)。境目のわずかな超えでは動かさない。 */
const OPAMP_SETTLE_MARGIN = 1;

/**
 * 状態ごとに線形な素子(区分線形)のモデル。
 * 1 ステップの中で「今の状態でスタンプ → 解く → 矛盾していれば状態を切り替える」を収束するまで繰り返す。
 */
export interface StatefulModel<E extends ElementSpec, S extends string> {
  /** シミュレーション開始時の状態 */
  initial: S;
  /** 状態 state のときの線形モデルを書き込む */
  stamp(sys: System, el: E, state: S): void;
  /**
   * 解いた節点電圧 v で、今の状態と矛盾していないか調べる。矛盾していれば移るべき状態、なければ state を返す。
   * history はこのステップで通った状態(ステップ開始時の状態から順に。最後が state)。
   * 「同じ状態に 2 回目に入るなら別の状態にする」のような、素子ごとの規則を書くのに使う。
   */
  next(el: E, state: S, v: (node: NodeId) => number, history: readonly S[]): S;
  /**
   * どの素子も切り替えない(収束する)ときにだけ呼ぶ(T309)。今の状態の解があり得ないなら移るべき状態、なければ state。
   * history を見る next の規則で、あり得ない解に固まるのを外す。
   */
  settle?(el: E, state: S, v: (node: NodeId) => number): S;
  /** 1 回の反復で、矛盾した素子をいっせいに切り替える('all')か、1 個だけ切り替える('one')か */
  flip: 'all' | 'one';
  /** flip が 'one' のとき、1 個ずつ数える組の名前。同じ group のモデルはまとめて 1 個。省略時はモデルごと */
  group?: string;
  /** flip が 'one' のとき、どの切り替えを先にするか。小さいほど先。同じなら素子の並び順。省略時は 0 */
  priority?(from: S, to: S): number;
  /** flip が 'one' のとき、priority が同じなら、長く矛盾している素子から切り替える(T338)。priority があればそちらが先 */
  oldestFirst?: true;
  /** 記録する電流(素子ごとの向き。ダイオードの仲間はアノード → カソード)。省略した素子は記録しない */
  current?(el: E, state: S, v: (node: NodeId) => number): number;
  /**
   * 端子ごとに複数の電流を記録する素子(T47。トランジスタ)。キーは `<id>:<suffix>`。
   * of は suffixes と同じ順の電流を返す。
   */
  terminalCurrents?: {
    suffixes: readonly string[];
    of(el: E, state: S, v: (node: NodeId) => number): number[];
  };
}

/** 状態を持つ素子の kind。新しい素子はここと MODELS に足す。 */
export type DeviceKind = 'diode' | 'led' | 'zener' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'gate';
export type DeviceSpec = Extract<ElementSpec, { kind: DeviceKind }>;
type DiodeSpec = Extract<ElementSpec, { kind: 'diode' }>;
type LedSpec = Extract<ElementSpec, { kind: 'led' }>;
type ZenerSpec = Extract<ElementSpec, { kind: 'zener' }>;
type NpnSpec = Extract<ElementSpec, { kind: 'npn' }>;
type OpampSpec = Extract<ElementSpec, { kind: 'opamp' }>;

/** ダイオード: オン = 0.7 V + 10 Ω、オフ = 開放。初期はオフ。矛盾した素子はいっせいに切り替える。 */
export const diodeModel: StatefulModel<DiodeSpec, 'off' | 'on'> = {
  initial: 'off',
  flip: 'all',
  stamp(sys, el, state) {
    stampDiode(sys, el.anode, el.cathode, state === 'on');
  },
  next(el, state, v) {
    const vak = v(el.anode) - v(el.cathode);
    if (state === 'on') return diodeCurrent(vak, true) < 0 ? 'off' : 'on';
    return vak > DIODE_VF ? 'on' : 'off';
  },
  current(el, state, v) {
    return diodeCurrent(v(el.anode) - v(el.cathode), state === 'on');
  },
};

/** LED: ダイオードと同じ 2 状態で、降下 2.0 V・オン抵抗 10 Ω(T46)。 */
export const ledModel: StatefulModel<LedSpec, 'off' | 'on'> = {
  initial: 'off',
  flip: 'all',
  stamp(sys, el, state) {
    if (state === 'on') stampDrop(sys, el.anode, el.cathode, LED_VF, LED_ON_OHMS);
  },
  next(el, state, v) {
    const vak = v(el.anode) - v(el.cathode);
    if (state === 'on') return vak < LED_VF ? 'off' : 'on'; // 電流 (v_ak − 2.0)/10 < 0
    return vak > LED_VF ? 'on' : 'off';
  },
  current(el, state, v) {
    return state === 'on' ? (v(el.anode) - v(el.cathode) - LED_VF) / LED_ON_OHMS : 0;
  },
};

type ZenerState = 'off' | 'forward' | 'breakdown';

/** ツェナーの電流(アノード → カソード)。降伏中は負(カソード → アノードへ流れる)。 */
function zenerCurrent(el: ZenerSpec, state: ZenerState, vak: number): number {
  if (state === 'forward') return (vak - DIODE_VF) / DIODE_ON_OHMS;
  if (state === 'breakdown') return (vak + el.vz) / ZENER_BREAKDOWN_OHMS; // = −(v_ka − vz)/2
  return 0;
}

/**
 * ツェナーダイオード(T46): オフ・順(ダイオードと同じ 0.7 V + 10 Ω)・降伏(カソード → アノードへ (v_ka − vz)/2 Ω)。
 * 初期はオフ。矛盾した素子はいっせいに切り替える。
 */
export const zenerModel: StatefulModel<ZenerSpec, ZenerState> = {
  initial: 'off',
  flip: 'all',
  stamp(sys, el, state) {
    if (state === 'forward') stampDrop(sys, el.anode, el.cathode, DIODE_VF, DIODE_ON_OHMS);
    else if (state === 'breakdown') stampDrop(sys, el.cathode, el.anode, el.vz, ZENER_BREAKDOWN_OHMS);
  },
  next(el, state, v) {
    const vak = v(el.anode) - v(el.cathode);
    if (state === 'forward') return zenerCurrent(el, state, vak) < 0 ? 'off' : 'forward';
    if (state === 'breakdown') return -zenerCurrent(el, state, vak) < 0 ? 'off' : 'breakdown';
    if (vak > DIODE_VF) return 'forward';
    if (-vak > el.vz) return 'breakdown';
    return 'off';
  },
  current(el, state, v) {
    return zenerCurrent(el, state, v(el.anode) - v(el.cathode));
  },
};

export type NpnState = 'cutoff' | 'active' | 'saturation';

/** トランジスタのベース電流・コレクタ電流(どちらも端子へ流れ込む向き)。 */
function npnCurrents(el: NpnSpec, state: NpnState, v: (node: NodeId) => number): { ib: number; ic: number } {
  if (state === 'cutoff') return { ib: 0, ic: 0 };
  const ve = v(el.emitter);
  const ib = (v(el.base) - ve - DIODE_VF) / DIODE_ON_OHMS;
  const ic = state === 'active' ? NPN_BETA * ib : (v(el.collector) - ve - NPN_VCE_SAT) / NPN_SAT_OHMS;
  return { ib, ic };
}

/**
 * トランジスタ NPN(T47): 遮断(何も書かない)・能動・飽和の区分線形。
 * 能動: B–E は 0.7 V + 10 Ω、C → E に β·(v_BE − 0.7)/10 の電圧制御電流源。飽和: B–E は同じ、C–E は 0.2 V + 1 Ω。
 * 1 回の反復で切り替えるのは 1 個だけで、遮断への切り替えを先にする(マルチバイブレータで行き来しないように)。初期は遮断。
 * group: 'bjt' で PNP と同じ組にして、1 個ずつを NPN と PNP でまとめて数える。
 * 遮断から能動へ移るとき、このステップで能動を 2 回通っていたら、能動を飛ばして飽和へ移す(正帰還で能動 ⇄ 遮断を行き来しないように)。
 */
export const npnModel: StatefulModel<NpnSpec, NpnState> = {
  initial: 'cutoff',
  flip: 'one',
  group: 'bjt',
  priority(_from, to) {
    return to === 'cutoff' ? 0 : 1;
  },
  stamp(sys, el, state) {
    if (state === 'cutoff') return;
    stampDrop(sys, el.base, el.emitter, DIODE_VF, DIODE_ON_OHMS);
    if (state === 'active') {
      // I_C = (β/10)·(v_B − v_E) − β·0.07 を C → E へ
      const gm = NPN_BETA / DIODE_ON_OHMS;
      stampVccs(sys, el.collector, el.emitter, el.base, el.emitter, gm);
      stampCurrent(sys, el.emitter, el.collector, gm * DIODE_VF);
    } else {
      stampDrop(sys, el.collector, el.emitter, NPN_VCE_SAT, NPN_SAT_OHMS);
    }
  },
  next(el, state, v, history) {
    const vbe = v(el.base) - v(el.emitter);
    if (state === 'cutoff') {
      if (vbe <= DIODE_VF) return 'cutoff';
      // 正帰還で「能動 ⇄ 遮断」を行き来したら(能動を 2 回通ったら)、能動を飛ばして飽和へ
      return history.filter((h) => h === 'active').length >= 2 ? 'saturation' : 'active';
    }
    const { ib, ic } = npnCurrents(el, state, v);
    if (ib < 0) return 'cutoff';
    if (state === 'active') return v(el.collector) - v(el.emitter) < NPN_VCE_SAT ? 'saturation' : 'active';
    return ic > NPN_BETA * ib ? 'active' : 'saturation';
  },
  terminalCurrents: {
    suffixes: ['c', 'b'],
    of(el, state, v) {
      const { ib, ic } = npnCurrents(el, state, v);
      return [ic, ib];
    },
  },
};

export type OpampState = 'linear' | 'high' | 'low';

/**
 * オペアンプ(T48): 出力は GND に対して出し、入力に電流は流れない。
 * 線形: out–GND に 1 Ω と、GND → out へ A·(v₊ − v₋)/1 Ω の電圧制御電流源(A = 1e5)。上・下: out–GND に 1 Ω と ±9 V/1 Ω の電流源。
 * 1 ステップの中で同じ飽和の状態に 2 回目に入ろうとしたら線形にする(負帰還で上下を行き来しないように)。
 * 初期は上(全部 0 V から始まる発振器が動き出すように)。矛盾した素子はいっせいに切り替える。
 */
export const opampModel: StatefulModel<OpampSpec, OpampState> = {
  initial: 'high',
  flip: 'all',
  stamp(sys, el, state) {
    stampConductance(sys, el.out, 0, 1 / OPAMP_OUT_OHMS);
    if (state === 'linear') stampVccs(sys, 0, el.out, el.plus, el.minus, OPAMP_GAIN / OPAMP_OUT_OHMS);
    else stampCurrent(sys, 0, el.out, (state === 'high' ? OPAMP_VSAT : -OPAMP_VSAT) / OPAMP_OUT_OHMS);
  },
  // `<id>:out`(T65): オペアンプから out の節点へ流れ出る電流 = (出力の目標 − v_out)/出力抵抗
  terminalCurrents: {
    suffixes: ['out'],
    of(el, state, v) {
      const target =
        state === 'linear' ? OPAMP_GAIN * (v(el.plus) - v(el.minus)) : state === 'high' ? OPAMP_VSAT : -OPAMP_VSAT;
      return [(target - v(el.out)) / OPAMP_OUT_OHMS];
    },
  },
  next(el, state, v, history) {
    let to: OpampState;
    if (state === 'linear') {
      const out = v(el.out);
      to = out > OPAMP_VSAT ? 'high' : out < -OPAMP_VSAT ? 'low' : 'linear';
    } else {
      const drive = OPAMP_GAIN * (v(el.plus) - v(el.minus));
      to = drive >= OPAMP_VSAT ? 'high' : drive <= -OPAMP_VSAT ? 'low' : 'linear';
    }
    // 同じ飽和の状態に 2 回目に入るなら線形(ステップ開始時の状態も 1 回目に数える)
    if (to !== state && to !== 'linear' && history.includes(to)) return 'linear';
    return to;
  },
  // 線形のまま ±VSAT を大きく超えた解は飽和へ戻す(T309)。ほかの素子の切り替えの途中(FET の貫通電流で電源が沈むなど)で
  // 上下を 1 回ずつ通ると、next は線形から出られず、出力が A·(v₊ − v₋) の何 kV にもなる。
  settle(el, state, v) {
    if (state !== 'linear') return state;
    const out = v(el.out);
    if (out > OPAMP_VSAT + OPAMP_SETTLE_MARGIN) return 'high';
    return out < -(OPAMP_VSAT + OPAMP_SETTLE_MARGIN) ? 'low' : state;
  },
};

/** kind ごとのモデルの表 */
export type ModelTable = { [K in DeviceKind]: StatefulModel<Extract<ElementSpec, { kind: K }>, string> };

/** 状態を持つ素子の kind と、そのモデル */
export const MODELS: ModelTable = {
  diode: diodeModel,
  led: ledModel,
  zener: zenerModel,
  npn: npnModel,
  pnp: pnpModel, // T100(src/sim/pnp.ts)
  nmos: mosModel, // T101(src/sim/mos.ts)。N と P で同じオブジェクト
  pmos: mosModel,
  opamp: opampModel,
  gate: gateModel, // T116(src/sim/gate.ts)
};

export function isDevice(el: ElementSpec): el is DeviceSpec {
  return Object.hasOwn(MODELS, el.kind);
}

interface DeviceEntry {
  el: DeviceSpec;
  model: StatefulModel<DeviceSpec, string>;
  state: string;
  history: string[];
  /** 続けて矛盾している反復の数(T338) */
  waiting: number;
}

/** 切り替えの候補(entries の添字と移る先の状態) */
interface Change {
  index: number;
  to: string;
}

/** ネットリストの中の、状態を持つ素子の集まり。状態はステップをまたいで引き継ぐ。 */
export class DeviceBank {
  private readonly entries: DeviceEntry[];
  /** 1 ステップの反復の上限(ゲートが多いほど広い) */
  readonly maxIterations: number;

  /** models はテストで差し替えるためのもの(書いていない kind は MODELS のまま)。ふだんは省く。 */
  constructor(elements: readonly ElementSpec[], models: Partial<ModelTable> = MODELS) {
    this.entries = elements.filter(isDevice).map((el) => {
      const model = (models[el.kind] ?? MODELS[el.kind]) as StatefulModel<DeviceSpec, string>;
      return { el, model, state: model.initial, history: [model.initial], waiting: 0 };
    });
    const gates = this.entries.filter((e) => e.el.kind === 'gate').length;
    this.maxIterations = Math.max(MAX_DEVICE_ITERATIONS, gates * ITERATIONS_PER_GATE);
  }

  get size(): number {
    return this.entries.length;
  }

  /** 素子の設定値だけ差し替える(T281。状態は保つ)。形は同じ(状態を持つ素子の数・並びが同じ)であること。 */
  replaceElements(elements: readonly ElementSpec[]): void {
    let i = 0;
    for (const el of elements) if (isDevice(el)) this.entries[i++].el = el;
  }

  /** ステップの始めに呼ぶ。通った状態の履歴を、今の状態だけにする。 */
  beginStep(): void {
    for (const e of this.entries) {
      e.history = [e.state];
      e.waiting = 0;
    }
  }

  /** 今の状態で全素子をスタンプする。 */
  stamp(sys: System): void {
    for (const e of this.entries) e.model.stamp(sys, e.el, e.state);
  }

  /** 解いた電圧で状態を見直し、切り替えるものを返す(まだ切り替えない)。空なら収束。 */
  propose(v: (node: NodeId) => number): Change[] {
    const all: Change[] = [];
    const one = new Map<string | StatefulModel<DeviceSpec, string>, Change>();
    this.entries.forEach((e, index) => {
      const to = e.model.next(e.el, e.state, v, e.history);
      e.waiting = to === e.state ? 0 : e.waiting + 1;
      if (to === e.state) return;
      const change = { index, to };
      if (e.model.flip === 'all') {
        all.push(change);
        return;
      }
      // 'one': group ごと(なければモデルごと)に、優先度のいちばん小さい 1 個だけ
      const key = e.model.group ?? e.model;
      const best = one.get(key);
      if (!best || this.rank(change) < this.rank(best)) one.set(key, change);
    });
    if (all.length === 0 && one.size === 0) return this.settleChanges(v);
    return [...all, ...one.values()].sort((a, b) => a.index - b.index);
  }

  /** 収束するはずのときに、あり得ない解のままの素子(settle)。 */
  private settleChanges(v: (node: NodeId) => number): Change[] {
    const out: Change[] = [];
    this.entries.forEach((e, index) => {
      const to = e.model.settle?.(e.el, e.state, v) ?? e.state;
      if (to !== e.state) out.push({ index, to });
    });
    return out;
  }

  /** propose の結果を当てはめる。 */
  apply(changes: readonly Change[]): void {
    for (const { index, to } of changes) {
      const e = this.entries[index];
      e.state = to;
      e.history.push(to);
    }
  }

  /** 記録する電流のキー(モデルに current があれば素子 id、terminalCurrents があれば `<id>:<suffix>`) */
  currentIds(): string[] {
    const out: string[] = [];
    for (const e of this.entries) {
      if (e.model.current) out.push(e.el.id);
      for (const suffix of e.model.terminalCurrents?.suffixes ?? []) out.push(`${e.el.id}:${suffix}`);
    }
    return out;
  }

  /** 今の状態と解いた電圧 v での、記録する電流(キー → A。キーは currentIds と同じ)。 */
  currents(v: (node: NodeId) => number): [string, number][] {
    const out: [string, number][] = [];
    for (const e of this.entries) {
      if (e.model.current) out.push([e.el.id, e.model.current(e.el, e.state, v)]);
      const tc = e.model.terminalCurrents;
      if (tc) {
        const amps = tc.of(e.el, e.state, v);
        tc.suffixes.forEach((suffix, i) => out.push([`${e.el.id}:${suffix}`, amps[i]]));
      }
    }
    return out;
  }

  /** 素子 id → 今の状態(テスト・調べもの用) */
  states(): Record<string, string> {
    return Object.fromEntries(this.entries.map((e) => [e.el.id, e.state]));
  }

  private rank(change: Change): number {
    const e = this.entries[change.index];
    if (e.model.priority) return e.model.priority(e.state, change.to);
    return e.model.oldestFirst ? -e.waiting : 0;
  }
}
