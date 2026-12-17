// 盤の上のポップアップ(T39)。選んだ部品のそばに出す小さな箱。交換の値の格子・T45 の「調整」のスライダで使う。
import { h } from './dom';
import { placeOver, placePopover } from './popoverPlace';
import type { AreaRect, PopoverSide } from './popoverPlace';

/** アンカーの画面上の箱(getBoundingClientRect と同じ座標)。 */
export type AnchorRect = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;

export interface PopoverOptions {
  /** 見出し(✕ ボタンと並べる)。 */
  title?: string;
  className?: string;
  /** 幅(px)。表示領域より広ければ縮める。既定 340。 */
  width?: number;
  /** 先に試す側(ツールバーの反対側など)。置き直すたびに呼ぶ。 */
  prefer?(): 'above' | 'below';
  /** この箱に重ねて出す(置き直すたびに呼ぶ)。null なら anchor の上か下。 */
  over?(): AnchorRect | null;
  /** 置いた側を知らせる(ツールバーと同じ側なら呼び出し側がツールバーを隠す)。 */
  onPlace?(side: PopoverSide): void;
  /** true を返す要素への pointerdown では閉じない(開閉のボタンなど)。 */
  ignoreOutside?(target: Node): boolean;
  /** 閉じたとき(どの閉じ方でも 1 回だけ)。 */
  onClose?(): void;
}

export interface Popover {
  el: HTMLElement;
  /** アンカーの位置に合わせて置き直す(パン・ズーム・描き直しのたびに呼ぶ)。 */
  reposition(): void;
  close(): void;
}

const DEFAULT_WIDTH = 340;

/**
 * host(`.board-area`)の中に、anchor の上か下に出す。入りきらなければ host の上端から下端まで広げ、中身をスクロールさせる。
 * 外側の pointerdown・Esc・✕ で閉じる。選択の変化・パン(pointerdown で閉じる)は呼び出し側か外側のタップで閉じる。
 */
export function openPopover(
  host: HTMLElement,
  anchor: () => AnchorRect | null,
  body: HTMLElement,
  opts: PopoverOptions = {},
): Popover {
  const closeBtn = h('button', { class: 'popover-close', type: 'button', 'aria-label': '閉じる' }, '✕');
  const head = opts.title ? h('div', { class: 'popover-head' }, h('span', { class: 'popover-title' }, opts.title), closeBtn) : null;
  const scroller = h('div', { class: 'popover-body' }, body);
  const el = h(
    'div',
    { class: `popover${opts.className ? ` ${opts.className}` : ''}`, role: 'dialog', 'aria-label': opts.title ?? '' },
    head,
    scroller,
  );
  host.append(el);

  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    document.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('keydown', onKey, true);
    el.remove();
    opts.onClose?.();
  };

  const onPointerDown = (e: PointerEvent): void => {
    const t = e.target;
    if (!(t instanceof Node) || el.contains(t) || opts.ignoreOutside?.(t)) return;
    close();
  };
  // 盤面の Esc(選択を外す)より先に受けて、ポップアップだけ閉じる
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.stopImmediatePropagation();
    close();
  };
  document.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('keydown', onKey, true);
  closeBtn.addEventListener('click', close);

  const reposition = (): void => {
    if (closed) return;
    const hostRect = host.getBoundingClientRect();
    const area = { w: hostRect.width, h: hostRect.height };
    const inArea = (r: AnchorRect | null): AreaRect | null =>
      r ? { x: r.left - hostRect.left, y: r.top - hostRect.top, w: r.width, h: r.height } : null;
    const anchorRect = inArea(anchor());
    const overRect = inArea(opts.over?.() ?? null);
    // 自然な高さを測る(幅を決めてから)
    const w = Math.min(opts.width ?? DEFAULT_WIDTH, area.w);
    el.style.width = `${w}px`;
    el.style.maxHeight = 'none';
    const size = { w, h: el.offsetHeight };
    const spot = overRect ? placeOver(overRect, size, area) : placePopover(anchorRect, size, area, opts.prefer?.() ?? 'below');
    el.style.width = `${Math.round(spot.w)}px`;
    el.style.maxHeight = spot.maxH === null ? '' : `${Math.floor(spot.maxH)}px`;
    el.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
    el.dataset.side = spot.side;
    opts.onPlace?.(spot.side);
  };

  reposition();
  return { el, reposition, close };
}
