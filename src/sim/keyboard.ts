import { stampConductance, stampCurrent, SOURCE_RESISTANCE } from './stamps';
import type { System } from './stamps';
import { waveShape } from './source';
import type { ElementSpec, NodeId } from './types';

/** 鍵盤のゲートが押している間に出す電圧 [V] */
export const KEYBOARD_GATE_VOLTS = 9;
/** 鍵盤のゲートの内部抵抗 [Ω](コンデンサへ直接つないでもショートにならない) */
export const KEYBOARD_GATE_OHMS = 100;

/** 鍵の事象の時刻の判定の許容幅 [s](スイッチと同じ) */
const EVENT_EPS = 1e-9;

export type KeyboardSpec = Extract<ElementSpec, { kind: 'keyboard' }>;

/** 鍵盤 1 つの状態(T282)。ステップごとに `advanceKeyboard` が書き換える。 */
export interface KeyboardState {
  /** 位相(周期を単位に 0〜1 へ畳む)。直前のステップの位相 */
  phase: number;
  /** 直前のステップで効いていた高さ [Hz] */
  hz: number;
  /** 今のステップの音の起電力 [V] */
  emf: number;
  /** 今のステップのゲートの起電力 [V] */
  gateEmf: number;
}

/** `setKey` で決めた鍵(notes より優先)。hz は離したときも残す高さ */
export interface ForcedKey {
  pressed: boolean;
  hz: number;
}

export const createKeyboardState = (el: KeyboardSpec): KeyboardState => ({ phase: 0, hz: el.hz, emf: 0, gateEmf: 0 });

/** 時刻 t までの notes を時刻順に当てた、今の鍵(押しているか・高さ)。事象がなければ押さず高さ hz。 */
export function keyAt(el: KeyboardSpec, t: number): ForcedKey {
  let pressed = false;
  let hz = el.hz;
  let last = -Infinity;
  for (const e of el.notes) {
    if (e.t <= t + EVENT_EPS && e.t >= last) {
      last = e.t;
      pressed = e.hz !== null;
      if (e.hz !== null) hz = e.hz;
    }
  }
  return { pressed, hz };
}

/**
 * ステップ n(時刻 t = n·dt)の音・ゲートの起電力を決める。位相は φ₀ = 0、φₙ = φₙ₋₁ + fₙ₋₁·dt
 * (fₙ₋₁ は直前のステップで効いていた高さ。高さを変えても位相が飛ばない)。
 * 戻り値は今のステップの鍵(setKey の「離す」が高さを残すのに使う)。
 */
export function advanceKeyboard(el: KeyboardSpec, st: KeyboardState, n: number, dt: number, forced: ForcedKey | undefined): ForcedKey {
  if (n > 0) {
    const p = st.phase + st.hz * dt;
    st.phase = p - Math.floor(p);
  }
  const key = forced ?? keyAt(el, n * dt);
  st.hz = key.hz;
  st.emf = el.amplitude * waveShape(el.wave, st.phase);
  st.gateEmf = key.pressed ? KEYBOARD_GATE_VOLTS : 0;
  return key;
}

/** 音(out–com。内部抵抗 0.1 Ω)とゲート(gate–com。100 Ω)のノートン等価 */
export function stampKeyboard(sys: System, out: NodeId, gate: NodeId, com: NodeId, st: KeyboardState): void {
  stampConductance(sys, out, com, 1 / SOURCE_RESISTANCE);
  stampCurrent(sys, com, out, st.emf / SOURCE_RESISTANCE);
  stampConductance(sys, gate, com, 1 / KEYBOARD_GATE_OHMS);
  stampCurrent(sys, com, gate, st.gateEmf / KEYBOARD_GATE_OHMS);
}
