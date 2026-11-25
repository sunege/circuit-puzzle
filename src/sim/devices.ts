import { DIODE_VF, diodeCurrent, stampDiode } from './stamps';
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
}

/** 状態を持つ素子の kind。新しい素子はここと MODELS に足す。 */
export type DeviceKind = 'diode';
export type DeviceSpec = Extract<ElementSpec, { kind: DeviceKind }>;
type DiodeSpec = Extract<ElementSpec, { kind: 'diode' }>;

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
};

/** kind ごとのモデルの表 */
export type ModelTable = { [K in DeviceKind]: StatefulModel<Extract<ElementSpec, { kind: K }>, string> };

/** 状態を持つ素子の kind と、そのモデル */
export const MODELS: ModelTable = {
  diode: diodeModel,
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

  /** models はテストで差し替えるためのもの。ふだんは省く。 */
  constructor(elements: readonly ElementSpec[], models: ModelTable = MODELS) {
    this.entries = elements.filter(isDevice).map((el) => {
      const model = models[el.kind] as StatefulModel<DeviceSpec, string>;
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

  /** 素子 id → 今の状態(テスト・調べもの用) */
  states(): Record<string, string> {
    return Object.fromEntries(this.entries.map((e) => [e.el.id, e.state]));
  }

  private rank(change: Change): number {
    const e = this.entries[change.index];
    return e.model.priority?.(e.state, change.to) ?? 0;
  }
}
