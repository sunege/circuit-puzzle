// 実験室のグラフの見出し行の「🔊」ボタン(T99 → T208)。最後の測定のスピーカーの両端の電圧を AudioContext で鳴らす。
import { h } from '../dom';
import type { Measurement } from '../measure';
import { toSoundSamples } from '../soundBuffer';
import { labSoundSeries } from '../speakerSound';

const VOLUME = 0.3;
const NOTE = 'スピーカーの電圧を音にします。観測時間を短くして、100 Hz〜5 kHz の波で試してください';
const LABEL = 'スピーカーの音を聞く';
const OUT_NOTE = 'OUT1 の電圧を音にします(盤にスピーカーはありません)。観測時間が短い音の面の回路例で試してください';
const OUT_LABEL = 'OUT1 の電圧を音にして聞く';

export function createSoundButton(getMeasurement: () => Measurement | null, toast: (text: string) => void, outFallback: () => boolean = () => false): { el: HTMLButtonElement; sync(): void; stop(): void } {
  const el = h('button', { class: 'btn graph-sound', type: 'button', 'data-action': 'lab-sound', 'aria-label': LABEL, title: LABEL, hidden: '' }, '🔊');
  const seriesOf = (): ReturnType<typeof labSoundSeries> => {
    const m = getMeasurement();
    return m ? labSoundSeries(m.board, m.evaluation, outFallback()) : null;
  };
  let ctx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let told = false;
  const labelNow = (): string => (seriesOf()?.source === 'out1' ? OUT_LABEL : LABEL);
  const idle = (): void => {
    source = null;
    el.textContent = '🔊';
    el.setAttribute('aria-label', labelNow());
    el.title = labelNow();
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
    const series = seriesOf();
    if (!series) return;
    if (!told) {
      told = true;
      toast(series.source === 'out1' ? OUT_NOTE : NOTE);
    }
    try {
      ctx ??= new AudioContext();
      void ctx.resume();
      const samples = toSoundSamples(series.times, series.values, ctx.sampleRate);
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
      el.hidden = !seriesOf();
      if (el.hidden) stop();
      else if (!source) idle();
    },
    stop() {
      stop();
      void ctx?.close();
      ctx = null;
    },
  };
}
