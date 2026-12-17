// グラフの見出し行の「カーソル」ボタン(T127。実験室とパズルで使う)。押すたびに水平カーソルが 0 → 1 → 2 → 0 本。
import { h } from '../dom';
import { setGraphIcon } from '../graphIcons';
import type { GraphGeometry } from '../graph';
import { cycleCursors } from '../labView';
import type { LabScope } from './labScope';

export interface CursorButton {
  el: HTMLButtonElement;
  /** 本数の表示を合わせる。noWave が true(XY・周波数特性など)なら押せない。 */
  sync(noWave: boolean): void;
}

export function createCursorButton(scope: LabScope, geometry: () => GraphGeometry | null, icon = false): CursorButton {
  const el = h('button', { class: 'btn graph-hcursor-btn', type: 'button', 'data-action': 'lab-hcursor' }, 'カーソル');
  if (icon) {
    el.classList.add('graph-icon-btn');
    setGraphIcon(el, 'cursor');
  }
  const sync = (noWave: boolean): void => {
    const n = scope.get().cursors.length;
    el.setAttribute('aria-label', `水平カーソル(${n} 本)`);
    if (icon) el.title = `水平カーソル(${n} 本)`;
    el.classList.toggle('on', n > 0);
    el.setAttribute('aria-pressed', String(n > 0));
    el.disabled = noWave;
  };
  el.addEventListener('click', () => scope.set(cycleCursors(scope.get(), geometry()?.yRange ?? { lo: -5, hi: 5 })));
  sync(false); // 種類はこの時点ではまだ作られていない
  return { el, sync };
}
