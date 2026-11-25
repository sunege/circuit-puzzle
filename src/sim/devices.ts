import {
  DIODE_ON_OHMS,
  DIODE_VF,
  LED_ON_OHMS,
  LED_VF,
  ZENER_BREAKDOWN_OHMS,
  diodeCurrent,
  stampDiode,
  stampDrop,
} from './stamps';
import type { System } from './stamps';
import type { ElementSpec, NodeId } from './types';

/** 1 ステップの中で、状態を持つ素子を切り替えて解き直す回数の上限 */
export const MAX_DEVICE_ITERATIONS = 40;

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
  /** 1 回の反復で、矛盾した素子をいっせいに切り替える('all')か、1 個だけ切り替える('one')か */
  flip: 'all' | 'one';
  /** flip が 'one' のとき、どの切り替えを先にするか。小さいほど先。同じなら素子の並び順。省略時は 0 */
  priority?(from: S, to: S): number;
  /** 記録する電流(素子ごとの向き。ダイオードの仲間はアノード → カソード)。省略した素子は記録しない */
  current?(el: E, state: S, v: (node: NodeId) => number): number;
}

/** 状態を持つ素子の kind。新しい素子はここと MODELS に足す。 */
export type DeviceKind = 'diode' | 'led' | 'zener';
export type DeviceSpec = Extract<ElementSpec, { kind: DeviceKind }>;
type DiodeSpec = Extract<ElementSpec, { kind: 'diode' }>;
type LedSpec = Extract<ElementSpec, { kind: 'led' }>;
type ZenerSpec = Extract<ElementSpec, { kind: 'zener' }>;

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

/** kind ごとのモデルの表 */
export type ModelTable = { [K in DeviceKind]: StatefulModel<Extract<ElementSpec, { kind: K }>, string> };

/** 状態を持つ素子の kind と、そのモデル */
export const MODELS: ModelTable = {
  diode: diodeModel,
  led: ledModel,
  zener: zenerModel,
};

export function isDevice(el: ElementSpec): el is DeviceSpec {
  return Object.hasOwn(MODELS, el.kind);
}

interface DeviceEntry {
  el: DeviceSpec;
  model: StatefulModel<DeviceSpec, string>;
  state: string;
  history: string[];
}

/** 切り替えの候補(entries の添字と移る先の状態) */
interface Change {
  index: number;
  to: string;
}

/** ネットリストの中の、状態を持つ素子の集まり。状態はステップをまたいで引き継ぐ。 */
export class DeviceBank {
  private readonly entries: DeviceEntry[];

  /** models はテストで差し替えるためのもの(書いていない kind は MODELS のまま)。ふだんは省く。 */
  constructor(elements: readonly ElementSpec[], models: Partial<ModelTable> = MODELS) {
    this.entries = elements.filter(isDevice).map((el) => {
      const model = (models[el.kind] ?? MODELS[el.kind]) as StatefulModel<DeviceSpec, string>;
      return { el, model, state: model.initial, history: [model.initial] };
    });
  }

  get size(): number {
    return this.entries.length;
  }

  /** ステップの始めに呼ぶ。通った状態の履歴を、今の状態だけにする。 */
  beginStep(): void {
    for (const e of this.entries) e.history = [e.state];
  }

  /** 今の状態で全素子をスタンプする。 */
  stamp(sys: System): void {
    for (const e of this.entries) e.model.stamp(sys, e.el, e.state);
  }

  /** 解いた電圧で状態を見直し、切り替えるものを返す(まだ切り替えない)。空なら収束。 */
  propose(v: (node: NodeId) => number): Change[] {
    const all: Change[] = [];
    const one = new Map<StatefulModel<DeviceSpec, string>, Change>();
    this.entries.forEach((e, index) => {
      const to = e.model.next(e.el, e.state, v, e.history);
      if (to === e.state) return;
      const change = { index, to };
      if (e.model.flip === 'all') {
        all.push(change);
        return;
      }
      // 'one': モデルごとに、優先度のいちばん小さい 1 個だけ
      const best = one.get(e.model);
      if (!best || this.rank(change) < this.rank(best)) one.set(e.model, change);
    });
    return [...all, ...one.values()].sort((a, b) => a.index - b.index);
  }

  /** propose の結果を当てはめる。 */
  apply(changes: readonly Change[]): void {
    for (const { index, to } of changes) {
      const e = this.entries[index];
      e.state = to;
      e.history.push(to);
    }
  }

  /** 電流を記録する素子の id(モデルに current があるもの) */
  currentIds(): string[] {
    return this.entries.filter((e) => e.model.current).map((e) => e.el.id);
  }

  /** 今の状態と解いた電圧 v での、電流を記録する素子の電流(id → A)。 */
  currents(v: (node: NodeId) => number): [string, number][] {
    const out: [string, number][] = [];
    for (const e of this.entries) {
      if (e.model.current) out.push([e.el.id, e.model.current(e.el, e.state, v)]);
    }
    return out;
  }

  /** 素子 id → 今の状態(テスト・調べもの用) */
  states(): Record<string, string> {
    return Object.fromEntries(this.entries.map((e) => [e.el.id, e.state]));
  }

  private rank(change: Change): number {
    const e = this.entries[change.index];
    return e.model.priority?.(e.state, change.to) ?? 0;
  }
}
