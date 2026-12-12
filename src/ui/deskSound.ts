// 動く机の飾りの効果音(T301・T302)。Web Audio の合成で、音のファイルは使わない。
// 最初に鳴らすときに AudioContext を作り、机を壊すとき `close` で閉じる。消音なら鳴らさず、AudioContext も作らない。
// 新しい音は、`DeskSoundName` と `VOICES` に名前と鳴らし方を足す。テニス(T304)の音は `tennisSound`。
import { TUBE_LIT_MS, TUBE_WARM_MS } from './deskPlay';
import type { DeskEvent, DeskView } from './deskPlay';
import type { TennisEvent } from './tennisModel';

export type DeskSoundName = 'sip' | 'pour' | 'water' | 'sizzle' | 'led' | 'hum' | 'crunch' | 'beep' | 'chime' | 'pong' | 'tock' | 'whiff' | 'point';

export interface DeskSound {
  /** 名前で鳴らす。`arg` は音ごとの調整(led は本数、sizzle は強さ 0〜1、hum は秒、beep は高さの倍率)。消音・AudioContext なしなら何もしない。 */
  play(name: DeskSoundName, arg?: number): void;
  /** 鳴り続けている音を止める(真空管のブーン)。 */
  stop(name: DeskSoundName): void;
  /** 消すと、鳴っている音も聞こえなくなる。 */
  setMuted(muted: boolean): void;
  /** AudioContext を閉じる(机を壊すとき)。 */
  close(): void;
}

/** 全体の音量(控えめ)。 */
export const DESK_GAIN = 0.15;

/** 鳴り続ける音は、止める関数を返す。 */
type Voice = (ctx: AudioContext, out: AudioNode, t: number, arg: number) => (() => void) | void;

interface ToneOptions {
  from: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
}

function tone(ctx: AudioContext, out: AudioNode, t: number, o: ToneOptions): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.from, t);
  if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  const peak = o.gain ?? 1;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.015, o.dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + o.dur + 0.02);
}

interface NoiseOptions {
  dur: number;
  filter: BiquadFilterType;
  freq: number;
  gain?: number;
  /** 立ち上がり(秒)。短いと「ジュッ」、長いと「ずず」。 */
  attack?: number;
  /** 揺らす速さ(Hz)。流れる水のとぎれ。 */
  flutter?: number;
}

function noise(ctx: AudioContext, out: AudioNode, t: number, o: NoiseOptions): void {
  const length = Math.max(1, Math.floor(ctx.sampleRate * o.dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter;
  filter.frequency.value = o.freq;
  const g = ctx.createGain();
  const attack = o.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 1, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(filter).connect(g).connect(out);
  if (o.flutter) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = o.flutter;
    depth.gain.value = (o.gain ?? 1) * 0.5;
    lfo.connect(depth).connect(g.gain);
    lfo.start(t);
    lfo.stop(t + o.dur);
  }
  src.start(t);
}

/** 真空管のブーン: 低い音に倍音。温まりに合わせて大きくなり、終わりに小さくなる。 */
const hum: Voice = (ctx, out, t, arg) => {
  const dur = Math.max(0.6, arg);
  const warm = Math.min(TUBE_WARM_MS / 1000, dur * 0.5);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(0.55, t + warm);
  env.gain.setValueAtTime(0.55, t + dur - 0.4);
  env.gain.linearRampToValueAtTime(0, t + dur);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 700;
  env.connect(filter).connect(out);
  const oscs = ([[100, 'sawtooth', 0.6], [200, 'sine', 0.5], [301, 'sine', 0.25]] as const).map(([freq, type, gain]) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = gain;
    osc.connect(g).connect(env);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return osc;
  });
  return () => {
    const now = ctx.currentTime;
    env.gain.cancelScheduledValues(now);
    env.gain.setTargetAtTime(0, now, 0.04);
    for (const osc of oscs) osc.stop(now + 0.25);
  };
};

/** ギターアンプのようにひずんだ和音: 重ねた鋸波を WaveShaper でつぶす。 */
const crunch: Voice = (ctx, out, t) => {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(8 * ((i / (curve.length - 1)) * 2 - 1));
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2600;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 1);
  shaper.connect(filter).connect(env).connect(out);
  for (const freq of [110, 164.8, 220.5]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    g.gain.value = 0.35;
    osc.connect(g).connect(shaper);
    osc.start(t);
    osc.stop(t + 1.02);
  }
};

const VOICES: Record<DeskSoundName, Voice> = {
  hum,
  crunch,
  // ピッ
  beep: (ctx, out, t, arg) => tone(ctx, out, t, { from: 1000 * arg, dur: 0.09, type: 'square', gain: 0.35 }),
  // チリン: 高い音を短く重ねる
  chime: (ctx, out, t) => {
    [1318.5, 1661.2, 1975.5, 2637].forEach((f, i) => tone(ctx, out, t + i * 0.07, { from: f, dur: 0.5, gain: 0.5 }));
  },
  // ずず: 低いこもった息を 2 回
  sip: (ctx, out, t) => {
    noise(ctx, out, t, { dur: 0.16, filter: 'lowpass', freq: 500, gain: 1, attack: 0.06 });
    noise(ctx, out, t + 0.2, { dur: 0.2, filter: 'lowpass', freq: 380, gain: 1, attack: 0.08 });
  },
  // とぽぽ: だんだん高くなる水の玉
  pour: (ctx, out, t) => {
    [0, 0.13, 0.25, 0.35].forEach((d, i) => tone(ctx, out, t + d, { from: 280 + i * 60, to: 520 + i * 90, dur: 0.11, gain: 0.8 }));
  },
  // ちょろちょろ: 細かくとぎれる高めの水音と小さな玉
  water: (ctx, out, t) => {
    noise(ctx, out, t, { dur: 0.55, filter: 'bandpass', freq: 2400, gain: 0.5, attack: 0.05, flutter: 11 });
    [0.08, 0.22, 0.36].forEach((d, i) => tone(ctx, out, t + d, { from: 900 + i * 220, to: 1500 + i * 220, dur: 0.06, gain: 0.35 }));
  },
  // ジュッ: 一気に出て消える高い息。arg が小さいと弱く短い
  sizzle: (ctx, out, t, arg) => {
    const k = Math.min(1, Math.max(0.1, arg));
    noise(ctx, out, t, { dur: 0.12 + 0.28 * k, filter: 'highpass', freq: 3000, gain: k, attack: 0.008 });
  },
  // ポン: 打つ(arg が大きいと高い。コンピュータは低め)
  pong: (ctx, out, t, arg) => tone(ctx, out, t, { from: 520 * arg, to: 400 * arg, dur: 0.1, type: 'square', gain: 0.45 }),
  // トッ: はねる・ネットに当たる(小さく)
  tock: (ctx, out, t) => tone(ctx, out, t, { from: 200, to: 130, dur: 0.07, type: 'sine', gain: 0.5 }),
  // スッ: 空振り
  whiff: (ctx, out, t) => noise(ctx, out, t, { dur: 0.1, filter: 'bandpass', freq: 1800, gain: 0.25, attack: 0.03 }),
  // 点が入った: arg 1 は上がる 2 音(自分の点)、0 は下がる 2 音(相手の点)
  point: (ctx, out, t, arg) => {
    const [a, b] = arg >= 0.5 ? [660, 990] : [330, 220];
    tone(ctx, out, t, { from: a, dur: 0.14, type: 'square', gain: 0.35 });
    tone(ctx, out, t + 0.14, { from: b, dur: 0.22, type: 'square', gain: 0.35 });
  },
  // ポッ: 本数が増えるほど高い(全音ずつ)
  led: (ctx, out, t, arg) => {
    const n = Math.max(1, Math.round(arg));
    const f = 523.25 * 2 ** (((n - 1) * 2) / 12);
    tone(ctx, out, t, { from: f, to: f * 1.02, dur: 0.14, type: 'triangle', gain: 0.9 });
  },
};

/** 押して起きたことから、鳴らす音と調整を決める(鳴らさないものは null)。 */
export function soundForEvent(event: DeskEvent, view: DeskView): { name: DeskSoundName; arg?: number } | null {
  switch (event) {
    case 'mug-sip':
    case 'mug-empty':
      return { name: 'sip' };
    case 'mug-refill':
      return { name: 'pour' };
    case 'plant-water':
    case 'plant-wilt':
      return { name: 'water' };
    case 'iron-heat':
      return { name: 'sizzle', arg: 0.3 };
    case 'iron-sizzle':
      return { name: 'sizzle', arg: 1 };
    case 'board-led':
    case 'board-flow':
      return { name: 'led', arg: view.board.leds };
    case 'tube-on':
      return { name: 'hum', arg: (TUBE_WARM_MS + TUBE_LIT_MS) / 1000 };
    case 'tube-distort':
      return { name: 'crunch' };
    case 'scope-spin':
      return { name: 'beep' };
    case 'trophy-shine':
      return { name: 'chime' };
    case 'tester-read':
      return { name: 'beep' };
    default:
      return null;
  }
}

/** テニスで起きたことから、鳴らす音を決める(鳴らさないものは null)。 */
export function tennisSound(event: TennisEvent): { name: DeskSoundName; arg?: number } | null {
  switch (event.kind) {
    case 'hit':
      return { name: 'pong', arg: event.by === 'player' ? 1.15 : 0.85 };
    case 'bounce':
    case 'net':
      return { name: 'tock' };
    case 'whiff':
      return { name: 'whiff' };
    case 'point':
      return { name: 'point', arg: event.by === 'player' ? 1 : 0 };
    default:
      return null;
  }
}

/** 連鎖で、その飾りの番に鳴らす音。 */
export function chainSound(id: string): { name: DeskSoundName; arg?: number } | null {
  const sounds: Record<string, { name: DeskSoundName; arg?: number }> = {
    'desk-mug': { name: 'pour' },
    'desk-plant': { name: 'water' },
    'desk-tester': { name: 'beep', arg: 1.5 },
    'desk-iron': { name: 'sizzle', arg: 1 },
    'desk-breadboard': { name: 'led', arg: 5 },
    'desk-tube': { name: 'hum', arg: 1.4 },
    'desk-scope': { name: 'beep' },
    'desk-trophy': { name: 'chime' },
  };
  return sounds[id] ?? null;
}

export function createDeskSound(): DeskSound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;
  const stops = new Map<DeskSoundName, () => void>();

  const ensure = (): AudioContext | null => {
    if (ctx) return ctx;
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = DESK_GAIN;
      master.connect(ctx.destination);
    } catch {
      ctx = null; // AudioContext が使えない環境では黙る
    }
    return ctx;
  };

  return {
    play: (name, arg = 1) => {
      if (muted) return;
      const c = ensure();
      if (!c || !master) return;
      if (c.state === 'suspended') void c.resume();
      stops.get(name)?.(); // 鳴り続ける音は重ねない
      const stop = VOICES[name](c, master, c.currentTime + 0.01, arg);
      if (stop) stops.set(name, stop);
      else stops.delete(name);
    },
    stop: (name) => {
      if (ctx && ctx.state !== 'closed') stops.get(name)?.();
      stops.delete(name);
    },
    setMuted: (m) => {
      muted = m;
      if (master) master.gain.value = m ? 0 : DESK_GAIN;
    },
    close: () => {
      const c = ctx;
      ctx = null;
      master = null;
      stops.clear();
      if (c && c.state !== 'closed') void c.close();
    },
  };
}
