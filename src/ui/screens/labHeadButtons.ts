// 実験室のグラフの見出し行の「表示」「CSV」「🔊」をまとめる(play.ts の行数のため分けた)。
import { h } from '../dom';
import type { Measurement } from '../measure';
import { createCsvButton } from './labCsvButton';
import { createSoundButton } from './labSoundButton';
import { createCursorButton } from './labCursorButton';
import { createGraphModeButton } from './graphModeButton';
import type { GraphModeButton } from './graphModeButton';
import { createLabMeasureButton } from './labMeasureButton';
import { createLabViewControls } from './labViewControls';
import type { LabViewControlsOptions } from './labViewControls';

export interface LabHeadButtons {
  el: HTMLElement;
  sync(): void;
  /** グラフの表示の状態・XY が変わった(「表示」のポップアップを合わせる。T126)。 */
  syncView(): void;
  /** グラフの種類(T130)。 */
  mode: GraphModeButton;
  destroy(): void;
}

export function createLabHeadButtons(
  getMeasurement: () => Measurement | null,
  getName: () => string,
  toast: (text: string) => void,
  viewOptions: LabViewControlsOptions,
  outFallback: () => boolean = () => false,
  audio = false,
  extra?: { el: HTMLElement; destroy(): void },
): LabHeadButtons {
  const csv = createCsvButton(getMeasurement, getName);
  const sound = createSoundButton(getMeasurement, toast, outFallback, () => audio);
  const view = createLabViewControls(viewOptions);
  const mode = createGraphModeButton(viewOptions);
  const measureBtn = createLabMeasureButton(getMeasurement, viewOptions); // 自動測定(T128)
  const cursor = createCursorButton(viewOptions.scope, viewOptions.geometry); // 水平カーソル(T127)
  return {
    el: h('span', { class: 'graph-lab-buttons' }, mode.el, view.el, measureBtn.el, cursor.el, ...(extra ? [extra.el] : []), sound.el, csv.el),
    sync: () => (csv.sync(), sound.sync(), measureBtn.sync(), view.sync()),
    syncView: () => (mode.sync(), view.sync(), cursor.sync(viewOptions.mode() !== 'wave'), measureBtn.sync()),
    mode,
    destroy: () => (sound.stop(), view.destroy(), mode.destroy(), measureBtn.destroy(), extra?.destroy()),
  };
}
