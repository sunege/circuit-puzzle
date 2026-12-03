// 実験室のグラフの見出し行の「🔊」ボタン(T99)。最後の測定の測定点 1 を AudioContext で鳴らす。
import { readProbe } from '../../sim/probe';
import { h } from '../dom';
import type { Measurement } from '../measure';
import { toSoundSamples } from '../soundBuffer';

const VOLUME = 0.3;
const NOTE = '1 秒に 20 回より速い揺れが音として聞こえます。観測時間を短くして、100 Hz〜5 kHz の波で試してください';

export function createSoundButton(getMeasurement: () => Measurement | null, toast: (text: string) => void): { el: HTMLButtonElement; sync(): void; stop(): void } {
  const el = h('button', { class: 'btn graph-sound', type: 'button', 'data-action': 'lab-sound', 'aria-label': '測定点 1 を音で聞く', title: '測定点 1 を音で聞く', hidden: '' }, '🔊');
  let ctx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let told = false;
  const idle = (): void => {
    source = null;
    el.textContent = '🔊';
    el.setAttribute('aria-label', '測定点 1 を音で聞く');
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
  el.addEventListener('click', () => {
    if (source) return stop();
    const ev = getMeasurement()?.evaluation;
    const probe = ev?.probes.find((p) => p.kind === 'voltage'); // 電圧の測定点だけ(T183)
    if (!ev?.sim || !probe) return;
    if (!told) {
      told = true;
      toast(NOTE);
    }
    try {
      ctx ??= new AudioContext();
      void ctx.resume();
      const samples = toSoundSamples(ev.sim.times, readProbe(ev.sim, probe), ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = VOLUME;
      src.buffer = buffer;
      src.connect(gain).connect(ctx.destination);
      src.onended = () => {
        if (source === src) idle();
      };
      source = src;
      el.textContent = '■';
      el.setAttribute('aria-label', '音を止める');
      src.start();
    } catch {
      idle();
    }
  });
  return {
    el,
    sync() {
      el.hidden = !getMeasurement()?.evaluation.sim;
    },
    stop() {
      stop();
      void ctx?.close();
      ctx = null;
    },
  };
}
