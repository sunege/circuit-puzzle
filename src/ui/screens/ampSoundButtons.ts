// 音の面(sound: true)のグラフの見出し行の「目標」「出力」の音のボタン(スピーカーの絵と言葉。T196)。目標の波と OUT の波を、音量をそろえずに聞きくらべる。
import { readProbe } from '../../sim/probe';
import type { StageDef } from '../../stages/types';
import { inputPeakV, inputWave } from '../../stages/inputWave';
import { getReferenceWave } from '../../stages/target';
import { h } from '../dom';
import { graphIcon } from '../graphIcons';
import type { Measurement } from '../measure';
import { soundRepeats, toSoundSamples } from '../soundBuffer';
import { movingAverage, needsCarrierSmoothing } from '../soundSmooth';
import { wholePeriods } from '../wholePeriods';

/** 音の面の ±この電圧を最大の音量(0.8)にする。 */
export const AMP_FULL_SCALE_V = 2.5;
const VOLUME = 0.3;

/** 最初に 1 回出す説明。くり返す長さは観測時間(fromS があればその後ろだけ)。 */
function noteOf(stage: StageDef): string {
  const sec = Number((stage.durationS - (stage.judge.fromS ?? 0)).toPrecision(3));
  const reps = soundRepeats(sec);
  return reps <= 4 ? `スピーカーの電圧を音にします(${sec} 秒の波を ${reps} 回くり返す)` : `スピーカーの電圧を音にします(${sec} 秒の波をくり返して約 1 秒)`;
}

/**
 * 波の fromS 以降だけ(T219)。キャリアのある面は落ち着く前の波をくり返すとつなぎ目でプツプツ鳴るため。
 * fromS がない・0 以下なら元の並びのまま。
 */
export function soundWindow(wave: { times: Float64Array; values: Float64Array }, fromS: number | undefined): { times: Float64Array; values: Float64Array } {
  if (fromS === undefined || !(fromS > 0)) return wave;
  let i = 0;
  while (i < wave.times.length && wave.times[i] < fromS - 1e-12) i++;
  return { times: wave.times.subarray(i), values: wave.values.subarray(i) };
}

/** キャリアのある面は、窓を fromS で切る前に移動平均で電波の揺れを除く(T223)。グラフ・判定は生の値のまま。 */
function smoothed(stage: StageDef, wave: { times: Float64Array; values: Float64Array }): { times: Float64Array; values: Float64Array } {
  return needsCarrierSmoothing(stage.dtS) ? { times: wave.times, values: movingAverage(wave.times, wave.values) } : wave;
}

/** 発振の面は fromS 以降をさらに整数個の周期に切る(T227)。 */
function windowed(stage: StageDef, wave: { times: Float64Array; values: Float64Array }): { times: Float64Array; values: Float64Array } {
  const w = soundWindow(wave, stage.judge.fromS);
  return stage.judge.type === 'oscillation' ? wholePeriods(w) : w;
}

/** 鳴らす元の波(目標は想定解の生の波形、出力は測定点 1)。判定に fromS があればその後ろだけ。キャリアのある面は移動平均あり。発振の面は整数個の周期。 */
export function ampSoundWave(stage: StageDef, kind: AmpSoundKind, measurement: Measurement | null): { times: Float64Array; values: Float64Array } | null {
  if (kind === 'input') {
    const wave = inputWave(stage);
    return wave ? windowed(stage, smoothed(stage, wave)) : null;
  }
  if (kind === 'target') {
    const wave = getReferenceWave(stage); // 200 点に間引いた目標は階段になって割れるので、生の波形で鳴らす
    return wave ? windowed(stage, smoothed(stage, wave)) : null;
  }
  const ev = measurement?.evaluation;
  const probe = ev?.probes.find((p) => p.kind === 'voltage');
  if (!ev?.sim || !probe) return null;
  return windowed(stage, smoothed(stage, { times: ev.sim.times, values: readProbe(ev.sim, probe) }));
}

export type AmpSoundKind = 'input' | 'target' | 'output';

/** 最大の音量にする電圧。入力は目標・出力と同じ物差しで聞きくらべられるよう、入力の振れが大きければそれに合わせる(割れない)。 */
export function ampSoundScaleV(stage: StageDef): number {
  return Math.max(stage.soundScaleV ?? AMP_FULL_SCALE_V, inputPeakV(stage));
}

/** 「入力」の音のボタンを出すか(inputSource のある音の面だけ)。 */
export function showsInputSound(stage: StageDef): boolean {
  return showsAmpSound(stage) && stage.inputSource !== undefined;
}

/** ボタンの行を出すか(音の面だけ)。 */
export function showsAmpSound(stage: StageDef): boolean {
  return stage.sound === true && stage.lab !== true;
}

/** 「目標」はいつでも、「出力」は測定したあとだけ。 */
export function ampSoundShown(kind: AmpSoundKind, measurement: Measurement | null): boolean {
  return kind !== 'output' || measurement?.evaluation.sim != null;
}

export interface AmpSoundButtons {
  el: HTMLElement;
  sync(): void;
  stop(): void;
}

/** 鳴らす値の並び(console で振れ幅を確かめるためにも使う)。 */
export function ampSoundSamples(stage: StageDef, kind: AmpSoundKind, measurement: Measurement | null, sampleRate: number): Float32Array | null {
  const wave = ampSoundWave(stage, kind, measurement);
  return wave ? toSoundSamples(wave.times, wave.values, sampleRate, 1, ampSoundScaleV(stage)) : null;
}

export function createAmpSoundButtons(stage: StageDef, getMeasurement: () => Measurement | null, toast: (text: string) => void): AmpSoundButtons {
  const names: Record<AmpSoundKind, string> = { input: '入力', target: '目標', output: '出力' };
  const mk = (kind: AmpSoundKind): HTMLButtonElement =>
    h('button', { class: 'btn graph-sound graph-amp-sound', type: 'button', 'data-action': `amp-sound-${kind}`, 'aria-label': `${names[kind]}の音を聞く` }, graphIcon('sound'), names[kind]);
  const buttons: Record<AmpSoundKind, HTMLButtonElement> = { input: mk('input'), target: mk('target'), output: mk('output') };
  buttons.input.hidden = !showsInputSound(stage);
  let ctx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let playing: AmpSoundKind | null = null;
  let told = false;
  const idle = (): void => {
    if (playing) {
      buttons[playing].replaceChildren(graphIcon('sound'), names[playing]);
      buttons[playing].setAttribute('aria-label', `${names[playing]}の音を聞く`);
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
      toast(noteOf(stage));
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
      buttons[kind].replaceChildren(graphIcon('stop'), names[kind]); // 言葉は残して、幅を変えない
      buttons[kind].setAttribute('aria-label', '音を止める');
      src.start();
    } catch {
      idle();
    }
  };
  buttons.input.addEventListener('click', () => play('input'));
  buttons.target.addEventListener('click', () => play('target'));
  buttons.output.addEventListener('click', () => play('output'));
  const sync = (): void => {
    buttons.output.hidden = !ampSoundShown('output', getMeasurement());
  };
  buttons.output.hidden = true; // 測定のあとで sync() が出す(作った時点では measure がまだない)
  return {
    el: h('span', { class: 'graph-amp-sounds' }, buttons.input, buttons.target, buttons.output),
    sync,
    stop() {
      stop();
      void ctx?.close();
      ctx = null;
    },
  };
}
