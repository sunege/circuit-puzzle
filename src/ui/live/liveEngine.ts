// その場で鳴らす計算の核(T284)。純粋(DOM・Web Audio に触れない)。Worker(liveWorker.ts)が使い、vitest で試せる。
import { createStepper } from '../../sim/stepper';
import type { Stepper } from '../../sim/stepper';
import type { Netlist, NodeId } from '../../sim/types';

/** 音にする 2 つの節点と、フルスケール(サンプル 0.8)になる電圧 [V] */
export interface LiveTap {
  a: NodeId;
  b: NodeId;
  fullScaleV: number;
}

/** 測定点 1 を鳴らすときの物差し [V]。鍵盤の音 ±5 V がそのまま 0.8 になる */
export const LIVE_PROBE_FULL_SCALE_V = 5;
/** 先読みの目標 [フレーム]。48 kHz で約 43 ms */
export const LIVE_LEAD_FRAMES = 2048;
/** Worker が 1 回に計算して送るフレーム数 */
export const LIVE_CHUNK_FRAMES = 256;
/** AudioWorklet が「再生したフレーム数」を知らせる間隔 [フレーム] */
export const LIVE_REPORT_FRAMES = 1024;
/** 直流を除く 1 次のハイパスの遮断周波数 [Hz] */
export const LIVE_HIGHPASS_HZ = 10;
/** フルスケールの電圧を鳴らすときのサンプルの大きさ */
export const LIVE_PEAK = 0.8;
/** 表示用の小さな波形: 直近の長さ [s] と、1 ms あたりの点の数 */
export const LIVE_SCOPE_S = 0.02;
export const LIVE_SCOPE_POINTS_PER_MS = 8;

export interface LiveEngineOptions {
  netlist: Netlist;
  tap: LiveTap;
  sampleRate: number;
}

export interface LiveEngine {
  /** frames 刻み進め、ハイパス・物差しを通したサンプル(±1)を返す */
  render(frames: number): Float32Array;
  /** 鍵を押す(hz)・離す(null)。次の刻みから効く */
  key(id: string, hz: number | null): void;
  /** 値だけの変更なら状態を保って 'kept'。形が変わったら作り直して(ハイパスも初めから)'restarted' */
  update(netlist: Netlist, tap: LiveTap): 'kept' | 'restarted';
  /** 直近 20 ms のサンプル(1 ms あたり 8 点に間引いた 160 点ほど。古い順) */
  scope(): Float32Array;
  /** 直近の刻みの、音にする 2 点の電圧の差(ハイパスの前。テスト・表示用) */
  tapVoltage(): number;
  /** 計算が先読みに追いつかなかった回数(Worker が数える) */
  underruns: number;
}

/** 鍵盤の素子の id 一覧 */
const keyboardIds = (netlist: Netlist): string[] => netlist.elements.flatMap((e) => (e.kind === 'keyboard' ? [e.id] : []));

export function createLiveEngine(options: LiveEngineOptions): LiveEngine {
  const { sampleRate } = options;
  const dt = 1 / sampleRate;
  const decay = Math.exp(-2 * Math.PI * LIVE_HIGHPASS_HZ * dt); // 1 刻みあたりのハイパスの減り方
  let netlist = options.netlist;
  let tap = options.tap;
  let stepper: Stepper = createStepper(netlist, { dt });
  // 押している鍵(id → 高さ)。作り直したときに入れ直す。離した鍵は null
  const keys = new Map<string, number | null>();
  const applyKeys = (): void => {
    for (const id of keyboardIds(netlist)) stepper.setKey(id, keys.get(id) ?? null); // 押さない鍵は notes を見なくなる
  };
  applyKeys();

  // ハイパスの状態
  let prevIn = 0;
  let prevOut = 0;
  let primed = false;
  let lastTap = 0;

  // 小さな波形の輪(直近 LIVE_SCOPE_S 秒の出力)
  const ringLen = Math.max(2, Math.round(LIVE_SCOPE_S * sampleRate));
  const ring = new Float32Array(ringLen);
  let ringPos = 0;
  let ringFill = 0;

  return {
    underruns: 0,
    render(frames) {
      const out = new Float32Array(frames);
      const scale = LIVE_PEAK / tap.fullScaleV;
      for (let i = 0; i < frames; i++) {
        stepper.step();
        let v = stepper.voltage(tap.a) - stepper.voltage(tap.b);
        if (!Number.isFinite(v)) v = prevIn; // 計算が壊れても、ハイパスの状態を壊さない
        lastTap = v;
        if (!primed) {
          prevIn = v; // 最初の値との差は「ぽん」と鳴らさない
          primed = true;
        }
        prevOut = decay * (prevOut + v - prevIn);
        prevIn = v;
        const s = prevOut * scale;
        const y = s > 1 ? 1 : s < -1 ? -1 : s;
        out[i] = y;
        ring[ringPos] = y;
        ringPos = ringPos + 1 === ringLen ? 0 : ringPos + 1;
        if (ringFill < ringLen) ringFill++;
      }
      return out;
    },
    key(id, hz) {
      keys.set(id, hz);
      stepper.setKey(id, hz);
    },
    update(next, nextTap) {
      tap = nextTap;
      if (stepper.update(next)) {
        netlist = next;
        return 'kept';
      }
      netlist = next;
      stepper = createStepper(netlist, { dt });
      applyKeys();
      prevIn = 0;
      prevOut = 0;
      primed = false;
      return 'restarted';
    },
    scope() {
      const step = Math.max(1, Math.round(sampleRate / (LIVE_SCOPE_POINTS_PER_MS * 1000)));
      const count = Math.floor(ringFill / step);
      const out = new Float32Array(count);
      // 最新のサンプルから step ずつさかのぼって、古い順に並べる
      for (let k = 0; k < count; k++) {
        const back = (count - 1 - k) * step; // 最新から何サンプル前か
        out[k] = ring[(ringPos - 1 - back + ringLen * 2) % ringLen] as number;
      }
      return out;
    },
    tapVoltage: () => lastTap,
  };
}

/** 平均律の高さ [Hz]。midi 69 = A4 = 440 Hz */
export const noteHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export interface NoteStack {
  press(midi: number): void;
  release(midi: number): void;
  /** 今鳴らす鍵。後から押した鍵が優先で、離すと押したままの鍵へ戻る。なければ null */
  current(): number | null;
}

export function createNoteStack(): NoteStack {
  const held: number[] = [];
  return {
    press(midi) {
      const i = held.indexOf(midi);
      if (i >= 0) held.splice(i, 1);
      held.push(midi);
    },
    release(midi) {
      const i = held.indexOf(midi);
      if (i >= 0) held.splice(i, 1);
    },
    current: () => held[held.length - 1] ?? null,
  };
}
