import type { PotentialRange } from '../../board/potential';
import { h } from '../dom';
import { formatQuantity } from '../format';

export interface PotentialLegend {
  show(range: PotentialRange): void;
  hide(): void;
  destroy(): void;
}

/** 電位の色の凡例(T85)。盤の左上に、青 → 赤の帯と両端の電圧、灰色の四角と「不定」を出す。host は盤の枠(position: relative)。 */
export function createPotentialLegend(host: HTMLElement): PotentialLegend {
  let el: HTMLElement | null = null;
  const remove = (): void => {
    el?.remove();
    el = null;
  };
  return {
    show(range) {
      remove();
      el = h(
        'div',
        { class: 'pot-legend', 'aria-hidden': 'true' },
        h('span', { class: 'pot-legend-lo' }, (range.clamped ? '≤ ' : '') + formatQuantity(range.lo, 'V')),
        h('span', { class: 'pot-legend-bar' }),
        h('span', { class: 'pot-legend-hi' }, (range.clamped ? '≥ ' : '') + formatQuantity(range.hi, 'V')),
        h('span', { class: 'pot-legend-none' }),
        h('span', { class: 'pot-legend-none-text' }, '不定'),
      );
      host.append(el);
    },
    hide: remove,
    destroy: remove,
  };
}
