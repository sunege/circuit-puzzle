// 実験室のグラフの見出し行のスピーカーの絵のボタン(T99 → T208)。最後の測定のスピーカーの両端の電圧を AudioContext で鳴らす。
import { h } from '../dom';
import { setGraphIcon } from '../graphIcons';
import type { Measurement } from '../measure';
import { createLabSoundPlayer } from './labSoundPlayer';
import { labSoundSeries } from '../speakerSound';

const NOTE = 'スピーカーの電圧を音にします。観測時間を短くして、100 Hz〜5 kHz の波で試してください';
const LABEL = 'スピーカーの音を聞く';
const OUT_NOTE = 'OUT1 の電圧を音にします(ボードにスピーカーはありません)。観測時間が短い音のステージの回路例で試してください';
const OUT_LABEL = 'OUT1 の電圧を音にして聞く';

export function createSoundButton(getMeasurement: () => Measurement | null, toast: (text: string) => void, outFallback: () => boolean = () => false, hidden: () => boolean = () => false): { el: HTMLButtonElement; sync(): void; stop(): void } {
  const el = h('button', { class: 'btn graph-icon-btn graph-sound', type: 'button', 'data-action': 'lab-sound', 'aria-label': LABEL, title: LABEL, hidden: '' });
  setGraphIcon(el, 'sound');
  const seriesOf = (): ReturnType<typeof labSoundSeries> => {
    const m = getMeasurement();
    return m ? labSoundSeries(m.board, m.evaluation, outFallback()) : null;
  };
  const player = createLabSoundPlayer();
  let playing = false;
  let told = false;
  const labelNow = (): string => (seriesOf()?.source === 'out1' ? OUT_LABEL : LABEL);
  const idle = (): void => {
    playing = false;
    setGraphIcon(el, 'sound');
    el.setAttribute('aria-label', labelNow());
    el.title = labelNow();
  };
  const stop = (): void => {
    player.stop();
    idle();
  };
  el.addEventListener('click', () => {
    if (playing) return stop();
    const series = seriesOf();
    if (!series) return;
    if (!told) {
      told = true;
      toast(series.source === 'out1' ? OUT_NOTE : NOTE);
    }
    if (!player.play(series.times, series.values, { minSeconds: 1 }, idle)) return idle();
    playing = true;
    setGraphIcon(el, 'stop');
    el.setAttribute('aria-label', '音を止める');
    el.title = '音を止める';
  });
  return {
    el,
    sync() {
      el.hidden = hidden() || !seriesOf(); // 音響モードは「▶ 発音」が代わる(T269)
      if (el.hidden) stop();
      else if (!playing) idle();
    },
    stop() {
      stop();
      player.close();
    },
  };
}
