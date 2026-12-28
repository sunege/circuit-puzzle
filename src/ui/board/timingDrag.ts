// 「タイミング」の帯の境目をドラッグして、切り替える時刻を動かす。
import type { SwitchTiming } from '../../board/model';
import { h } from '../dom';
import { moveFlip, nearestFlip } from './timingModel';

/** これより小さい動きは押しただけとみなす [px]。 */
const DRAG_SLOP_PX = 3;

export interface TimingDragOptions {
  durationS: number;
  /** 帯(ここに重ねてつまみを置く)。 */
  strip: HTMLElement;
  get(): SwitchTiming;
  /** 動かしている間(0.1 秒動くごと)。 */
  move(timing: SwitchTiming): void;
  /** つかんでいる切り替えの番号。放したら null。 */
  active(index: number | null): void;
  /** 動かして放したとき(1 回だけ)。 */
  commit(): void;
}

export interface TimingDrag {
  /** 帯とつまみを重ねた箱。 */
  el: HTMLElement;
  /** つまみの数と位置を今の timing に合わせる。 */
  sync(): void;
}

export function createTimingDrag(o: TimingDragOptions): TimingDrag {
  const el = h('div', { class: 'timing-track' }, o.strip);
  // つまみはドラッグの間も作り直さない(タッチの途中で消えると動きが途切れる)
  const handles: HTMLElement[] = [];
  let drag: { pointerId: number; index: number; x: number; from: number; moved: boolean } | null = null;

  const sync = (): void => {
    const { flips } = o.get();
    while (handles.length > flips.length) handles.pop()?.remove();
    while (handles.length < flips.length) {
      const handle = h('div', { class: 'timing-handle', 'aria-hidden': 'true' });
      handles.push(handle);
      el.append(handle);
    }
    flips.forEach((t, i) => {
      handles[i].style.left = `${(t / o.durationS) * 100}%`;
    });
  };

  el.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0 || !handles.some((x) => x === e.target)) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    // つまみどうしが重なっていても、いちばん近い境目をつかむ
    const timing = o.get();
    const index = nearestFlip(timing, ((e.clientX - rect.left) / rect.width) * o.durationS);
    if (index < 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    drag = { pointerId: e.pointerId, index, x: e.clientX, from: timing.flips[index], moved: false };
    handles[index].classList.add('on');
    o.active(index);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < DRAG_SLOP_PX) return;
    drag.moved = true;
    const width = el.getBoundingClientRect().width;
    if (width <= 0) return;
    const now = o.get();
    const next = moveFlip(now, drag.index, drag.from + (dx / width) * o.durationS, o.durationS);
    if (next !== now) o.move(next);
  });
  const end = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { moved } = drag;
    drag = null;
    for (const x of handles) x.classList.remove('on');
    o.active(null);
    if (moved) o.commit();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  return { el, sync };
}
