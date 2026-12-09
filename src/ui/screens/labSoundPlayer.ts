// 実験室の音を鳴らす部分(T269): AudioContext を作る・サンプルを鳴らす・止める・終わりを知らせる。🔊(labSoundButton)と「▶ 発音」(labVoice)が使う。
import type { LabSettings } from '../../stages/lab';
import type { StageDef } from '../../stages/types';
import { toSoundSamples } from '../soundBuffer';

const VOLUME = 0.3;
/** 音響モードで、くり返さず 1 回だけ鳴らす観測時間の下限 [s]。 */
const ONCE_MIN_S = 0.1;

export interface SoundPlan {
  /** toSoundSamples の minSeconds(観測時間がこれより短ければくり返す) */
  minSeconds: number;
  /** toSoundSamples の fullScaleV(音響モードで音量の基準があるとき) */
  fullScaleV?: number;
}

/** 鳴らし方の決め方(純粋)。音響モードで観測時間が 0.1 s 以上なら 1 回だけ、基準の電圧があれば決まった倍率で。通常は約 1 秒になるまでくり返し、最大の振れでそろえる。 */
export function labSoundPlan(stage: Pick<StageDef, 'labAudio' | 'durationS'>, settings: Pick<LabSettings, 'soundScaleV'> | undefined): SoundPlan {
  if (!stage.labAudio) return { minSeconds: 1 };
  const minSeconds = stage.durationS >= ONCE_MIN_S - 1e-12 ? 0 : 1;
  const v = settings?.soundScaleV;
  return v !== undefined ? { minSeconds, fullScaleV: v } : { minSeconds };
}

export interface LabSoundPlayer {
  /** 鳴らす。始められたら true(AudioContext が使えないときは false)。終わる・止めると onEnd が呼ばれる。 */
  play(times: Float64Array, values: Float64Array, plan: SoundPlan, onEnd: () => void): boolean;
  /** 止める(鳴っていなければ何もしない。onEnd は呼ばない)。 */
  stop(): void;
  playing(): boolean;
  /** 鳴らし始めてからの秒数(出力の遅れを引き、0 未満は 0)。鳴っていなければ null。 */
  position(): number | null;
  /** 止めて AudioContext を閉じる。 */
  close(): void;
}

export function createLabSoundPlayer(): LabSoundPlayer {
  let ctx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let startedAt = 0;
  const halt = (): void => {
    const s = source;
    source = null;
    try {
      s?.stop();
    } catch {
      /* すでに止まっている */
    }
  };
  return {
    play(times, values, plan, onEnd) {
      halt();
      try {
        ctx ??= new AudioContext();
        void ctx.resume();
        const samples = toSoundSamples(times, values, ctx.sampleRate, plan.minSeconds, plan.fullScaleV);
        const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffer.copyToChannel(samples, 0);
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = VOLUME;
        src.buffer = buffer;
        src.connect(gain).connect(ctx.destination);
        src.onended = () => {
          if (source === src) {
            source = null;
            onEnd();
          }
        };
        source = src;
        startedAt = ctx.currentTime;
        src.start();
        return true;
      } catch {
        source = null;
        return false;
      }
    },
    stop: halt,
    playing: () => source !== null,
    position() {
      if (!source || !ctx) return null;
      const latency = ctx.outputLatency ?? ctx.baseLatency ?? 0;
      return Math.max(0, ctx.currentTime - startedAt - latency);
    },
    close() {
      halt();
      void ctx?.close();
      ctx = null;
    },
  };
}
