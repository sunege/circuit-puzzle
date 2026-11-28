// 実験室のグラフの見出し行の「CSV」「🔊」をまとめる(play.ts の行数のため分けた)。
import { h } from '../dom';
import type { Measurement } from '../measure';
import { createCsvButton } from './labCsvButton';
import { createSoundButton } from './labSoundButton';

export function createLabHeadButtons(getMeasurement: () => Measurement | null, getName: () => string, toast: (text: string) => void): { el: HTMLElement; sync(): void; destroy(): void } {
  const csv = createCsvButton(getMeasurement, getName);
  const sound = createSoundButton(getMeasurement, toast);
  return {
    el: h('span', { class: 'graph-lab-buttons' }, sound.el, csv.el),
    sync: () => (csv.sync(), sound.sync()),
    destroy: sound.stop,
  };
}
