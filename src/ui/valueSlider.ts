import { CATALOG } from '../board/catalog';
import type { PartType, PlacedPart } from '../board/model';
import type { StageDef } from '../stages/types';
import { h } from './dom';
import { formatValue } from './format';

type StageLike = Pick<StageDef, 'allowedValues'>;

/** その面で選べる値の候補(昇順)。allowedValues があればそれ、なければ E 系列。値を持たない部品は空。 */
export function valueCandidates(stage: StageLike, type: PartType): readonly number[] {
  if (type === 'battery' || type === 'resistor' || type === 'capacitor') {
    return stage.allowedValues?.[type] ?? CATALOG[type].candidates ?? [];
  }
  return [];
}

/** 候補の中で value に一番近い添字(同じ値があればそれ。比は対数で比べる)。候補が空なら -1。 */
export function nearestIndex(list: readonly number[], value: number | undefined): number {
  if (list.length === 0) return -1;
  if (value === undefined || !(value > 0)) return 0;
  let best = 0;
  let bestDist = Infinity;
  list.forEach((c, i) => {
    const d = Math.abs(Math.log(c / value));
    if (d < bestDist) {
      best = i;
      bestDist = d;
    }
  });
  return best;
}

export interface ValueSliderHandlers {
  /** スライダを動かしている間(盤面とグラフだけ更新する。履歴には積まない)。 */
  preview(partId: string, value: number): void;
  /** 値が決まったとき(指を離した・ボタンを押した)。履歴に 1 件積む。 */
  commit(partId: string, value: number): void;
}

export interface ValueSlider {
  el: HTMLElement;
  /** 選択中の部品を表示する。値のない部品・null で隠す。 */
  show(part: PlacedPart | null): void;
  destroy(): void;
}

/**
 * 値のスライダ。候補リストの添字を動かす(E 系列の値だけにスナップする)。
 * 候補が 1 つなら値だけ表示。抵抗は 1 段ずつ動かす −/+ ボタン付き。
 */
export function createValueSlider(stage: StageLike, handlers: ValueSliderHandlers): ValueSlider {
  const valueEl = h('span', { class: 'valuebar-value' });
  const minus = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '1 段下げる' }, '−');
  const plus = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '1 段上げる' }, '+');
  const range = h('input', { class: 'valuebar-range', type: 'range', min: '0', step: '1', 'aria-label': '値' });
  const el = h('div', { class: 'valuebar', hidden: '' }, valueEl, minus, range, plus);

  let part: PlacedPart | null = null;
  let list: readonly number[] = [];
  let dirty = false; // input が来たが change がまだ(離したときに確定する)

  const sync = (index: number): void => {
    if (!part) return;
    valueEl.textContent = formatValue(part.type, list[index]);
    minus.disabled = index <= 0;
    plus.disabled = index >= list.length - 1;
  };

  const step = (delta: number): void => {
    if (!part) return;
    const i = nearestIndex(list, part.value) + delta;
    if (i < 0 || i >= list.length) return;
    handlers.commit(part.id, list[i]);
  };
  minus.addEventListener('click', () => step(-1));
  plus.addEventListener('click', () => step(1));

  const commitRange = (): void => {
    if (!part || !dirty) return;
    dirty = false;
    handlers.commit(part.id, list[Number(range.value)]);
  };
  range.addEventListener('input', () => {
    if (!part) return;
    dirty = true;
    const i = Number(range.value);
    sync(i);
    handlers.preview(part.id, list[i]);
  });
  range.addEventListener('change', commitRange);
  range.addEventListener('blur', commitRange);

  return {
    el,
    show(next) {
      part = next;
      dirty = false;
      list = next ? valueCandidates(stage, next.type) : [];
      el.hidden = !next || list.length === 0;
      if (!next || list.length === 0) return;
      const single = list.length === 1;
      range.hidden = single;
      minus.hidden = single || next.type !== 'resistor';
      plus.hidden = minus.hidden;
      range.max = String(list.length - 1);
      const index = nearestIndex(list, next.value);
      range.value = String(index);
      sync(index);
    },
    destroy() {
      el.remove();
    },
  };
}
