// 実験室のグラフの見出し行の「表示」「CSV」「🔊」をまとめる(play.ts の行数のため分けた)。
import { h } from '../dom';
import type { Measurement } from '../measure';
import { createCsvButton } from './labCsvButton';
import { createSoundButton } from './labSoundButton';
import { cycleCursors } from '../labView';
import { createLabMeasureButton } from './labMeasureButton';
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
  const measureBtn = createLabMeasureButton(getMeasurement, viewOptions); // 自動測定(T128)
  // 水平カーソル(T127)。押すたびに 0 → 1 → 2 → 0 本
  const cursorBtn = h('button', { class: 'btn graph-hcursor-btn', type: 'button', 'data-action': 'lab-hcursor' }, 'カーソル');
  const syncCursor = (xy = viewOptions.isXy()): void => {
    const n = viewOptions.scope.get().cursors.length;
    cursorBtn.setAttribute('aria-label', `水平カーソル(${n} 本)`);
    cursorBtn.classList.toggle('on', n > 0);
    cursorBtn.setAttribute('aria-pressed', String(n > 0));
    cursorBtn.disabled = xy;
  };
  cursorBtn.addEventListener('click', () => {
    const range = viewOptions.geometry()?.yRange ?? { lo: -5, hi: 5 };
    viewOptions.scope.set(cycleCursors(viewOptions.scope.get(), range));
  });
  syncCursor(false); // xy はこの時点ではまだ作られていない
  return {
    el: h('span', { class: 'graph-lab-buttons' }, view.el, measureBtn.el, cursorBtn, sound.el, csv.el),
    sync: () => (csv.sync(), sound.sync(), measureBtn.sync(), view.sync()),
    syncView: () => (view.sync(), syncCursor(), measureBtn.sync()),
    destroy: () => (sound.stop(), view.destroy(), measureBtn.destroy()),
  };
}
