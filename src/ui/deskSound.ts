// 動く机の飾りの効果音(T301)。Web Audio の合成で、音のファイルは使わない。
// 最初に鳴らすときに AudioContext を作り、机を壊すとき `close` で閉じる。消音なら鳴らさず、AudioContext も作らない。
// T302(真空管・オシロ・トロフィー)・T304(テニス)は、`DeskSoundName` と `VOICES` に名前と鳴らし方を足す。
import type { DeskEvent, DeskView } from './deskPlay';

export type DeskSoundName = 'sip' | 'pour' | 'water' | 'sizzle' | 'led';

export interface DeskSound {
  /** 名前で鳴らす。`arg` は音ごとの調整(led は本数、sizzle は強さ 0〜1)。消音・AudioContext なしなら何もしない。 */
  play(name: DeskSoundName, arg?: number): void;
  setMuted(muted: boolean): void;
  /** AudioContext を閉じる(机を壊すとき)。 */
  close(): void;
}

/** 全体の音量(控えめ)。 */
export const DESK_GAIN = 0.15;

type Voice = (ctx: AudioContext, out: AudioNode, t: number, arg: number) => void;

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

const VOICES: Record<DeskSoundName, Voice> = {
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
    default:
      return null;
  }
}

export function createDeskSound(): DeskSound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;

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
      VOICES[name](c, master, c.currentTime + 0.01, arg);
    },
    setMuted: (m) => {
      muted = m;
    },
    close: () => {
      const c = ctx;
      ctx = null;
      master = null;
      if (c && c.state !== 'closed') void c.close();
    },
  };
}
