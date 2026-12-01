// 実験室のグラフの見出し行の「表示」「CSV」「🔊」をまとめる(play.ts の行数のため分けた)。
import { h } from '../dom';
import type { Measurement } from '../measure';
import { createCsvButton } from './labCsvButton';
import { createSoundButton } from './labSoundButton';
import { createLabViewControls } from './labViewControls';
import type { LabViewControlsOptions } from './labViewControls';

export interface LabHeadButtons {
  el: HTMLElement;
  sync(): void;
  /** グラフの表示の状態・XY が変わった(「表示」のポップアップを合わせる。T126)。 */
  syncView(): void;
  destroy(): void;
}

export function createLabHeadButtons(
  getMeasurement: () => Measurement | null,
  getName: () => string,
  toast: (text: string) => void,
  viewOptions: LabViewControlsOptions,
): LabHeadButtons {
  const csv = createCsvButton(getMeasurement, getName);
  const sound = createSoundButton(getMeasurement, toast);
  const view = createLabViewControls(viewOptions);
  return {
    el: h('span', { class: 'graph-lab-buttons' }, view.el, sound.el, csv.el),
    sync: () => (csv.sync(), sound.sync()),
    syncView: view.sync,
    destroy: () => (sound.stop(), view.destroy()),
  };
}
