// 音の面(sound: true)のグラフの見出し行の「🔊 目標」「🔊 出力」(T196)。目標の波と OUT の波を、音量をそろえずに聞きくらべる。
import { readProbe } from '../../sim/probe';
import type { StageDef } from '../../stages/types';
import { getTarget } from '../../stages/target';
import { h } from '../dom';
import type { Measurement } from '../measure';
import { toSoundSamples } from '../soundBuffer';

/** 音の面の ±この電圧を最大の音量(0.8)にする。 */
export const AMP_FULL_SCALE_V = 2.5;
const VOLUME = 0.3;
const NOTE = 'スピーカーの電圧を音にします(0.01 秒の波をくり返して 1 秒)';

export type AmpSoundKind = 'target' | 'output';

/** ボタンの行を出すか(音の面だけ)。 */
export function showsAmpSound(stage: StageDef): boolean {
  return stage.sound === true && stage.lab !== true;
}

/** 「🔊 目標」はいつでも、「🔊 出力」は測定したあとだけ。 */
export function ampSoundShown(kind: AmpSoundKind, measurement: Measurement | null): boolean {
  return kind === 'target' || measurement?.evaluation.sim != null;
}

export interface AmpSoundButtons {
  el: HTMLElement;
  sync(): void;
  stop(): void;
}

/** 鳴らす値の並び(console で振れ幅を確かめるためにも使う)。 */
export function ampSoundSamples(stage: StageDef, kind: AmpSoundKind, measurement: Measurement | null, sampleRate: number): Float32Array | null {
  if (kind === 'target') {
    const values = getTarget(stage).samples[0];
    if (!values) return null;
    const times = new Float64Array(values.length);
    for (let i = 0; i < values.length; i++) times[i] = (i / (values.length - 1)) * stage.durationS;
    return toSoundSamples(times, Float64Array.from(values), sampleRate, 1, AMP_FULL_SCALE_V);
  }
  const ev = measurement?.evaluation;
  const probe = ev?.probes.find((p) => p.kind === 'voltage');
  if (!ev?.sim || !probe) return null;
  return toSoundSamples(ev.sim.times, readProbe(ev.sim, probe), sampleRate, 1, AMP_FULL_SCALE_V);
}

export function createAmpSoundButtons(stage: StageDef, getMeasurement: () => Measurement | null, toast: (text: string) => void): AmpSoundButtons {
  const labels: Record<AmpSoundKind, string> = { target: '🔊 目標', output: '🔊 出力' };
  const mk = (kind: AmpSoundKind): HTMLButtonElement =>
    h('button', { class: 'btn graph-sound graph-amp-sound', type: 'button', 'data-action': `amp-sound-${kind}`, 'aria-label': `${kind === 'target' ? '目標' : '出力'}の音を聞く` }, labels[kind]);
  const buttons: Record<AmpSoundKind, HTMLButtonElement> = { target: mk('target'), output: mk('output') };
  let ctx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let playing: AmpSoundKind | null = null;
  let told = false;
  const idle = (): void => {
    if (playing) {
      buttons[playing].textContent = labels[playing];
      buttons[playing].setAttribute('aria-label', `${playing === 'target' ? '目標' : '出力'}の音を聞く`);
    }
    source = null;
    playing = null;
  };
  const stop = (): void => {
    const s = source;
    idle();
    try {
      s?.stop();
    } catch {
      /* すでに止まっている */
    }
  };
  const play = (kind: AmpSoundKind): void => {
    if (playing === kind) return stop();
    stop();
    if (!told) {
      told = true;
      toast(NOTE);
    }
    try {
      ctx ??= new AudioContext();
      void ctx.resume();
      const samples = ampSoundSamples(stage, kind, getMeasurement(), ctx.sampleRate);
      if (!samples) return;
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = VOLUME;
      src.buffer = buffer;
      src.connect(gain).connect(ctx.destination);
      src.onended = () => {
        if (source === src) idle();
      };
      source = src;
      playing = kind;
      buttons[kind].textContent = '■';
      buttons[kind].setAttribute('aria-label', '音を止める');
      src.start();
    } catch {
      idle();
    }
  };
  buttons.target.addEventListener('click', () => play('target'));
  buttons.output.addEventListener('click', () => play('output'));
  const sync = (): void => {
    buttons.output.hidden = !ampSoundShown('output', getMeasurement());
  };
  buttons.output.hidden = true; // 測定のあとで sync() が出す(作った時点では measure がまだない)
  return {
    el: h('span', { class: 'graph-amp-sounds' }, buttons.target, buttons.output),
    sync,
    stop() {
      stop();
      void ctx?.close();
      ctx = null;
    },
  };
}
