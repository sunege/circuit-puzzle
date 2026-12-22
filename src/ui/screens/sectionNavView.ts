// 一覧の目次(面の一覧のワールド T235・学ぶの一覧の章 T236)。
// 広い画面では一覧の左の縦の目次、狭い画面では一覧の上の横のバー(切り替えは CSS だけ)。
import { h } from '../dom';
import { activeSectionId } from '../sectionNav';
import type { SectionNavItem } from '../sectionNav';
import { lockIcon } from './stageCardParts';

export interface SectionNavOptions {
  /** `nav` の `aria-label`(「ワールドの目次」)。 */
  ariaLabel: string;
  /** 一覧の箱の中の見出しを探すセレクタ。 */
  headSelector: string;
  /** 見出しから項目の id。 */
  idOfHead: (head: HTMLElement) => number;
  /** 項目の `title` / `aria-label`。 */
  label: (it: SectionNavItem) => string;
  /** 項目の数の文(「★ 12 / 15」「修了 3 / 9」)。 */
  statText: (it: SectionNavItem) => string;
  /** 項目の絵(省くと番号だけ。ワールドの目次だけが渡す)。 */
  icon?: (it: SectionNavItem) => SVGSVGElement;
}

/** 先頭の合計。`label` は `aria-label`。 */
export interface SectionNavTotal {
  text: string | HTMLElement;
  label: string;
}

export interface SectionNav {
  el: HTMLElement;
  /** 項目と、先頭の合計を描き直す(光る項目とバーの位置は保つ)。 */
  render(items: readonly SectionNavItem[], total: SectionNavTotal): void;
  /** 一覧の箱の位置から、光る項目を合わせ直す。 */
  sync(): void;
  /** 一覧を動かしたあと、利用者がスクロールするまでこの項目を光らせる(短い最後の項目が上まで来ないときのため)。 */
  pin(id: number): void;
  /** その見出しが一覧の箱の上に来る位置へ飛び、`pin` する。 */
  jump(id: number): void;
  destroy(): void;
}

function itemButton(it: SectionNavItem, opts: SectionNavOptions, onPick: (id: number) => void): HTMLButtonElement {
  const cls = ['section-nav-item', it.complete ? 'complete' : '', it.locked ? 'locked' : ''].filter(Boolean).join(' ');
  const label = opts.label(it);
  const b = h(
    'button',
    { class: cls, type: 'button', 'data-section-id': String(it.id), title: label, 'aria-label': label },
    h(
      'span',
      { class: 'section-nav-line' },
      h('span', { class: 'section-nav-no' }, it.no ?? String(it.id)),
      opts.icon ? h('span', { class: 'section-nav-icon' }, opts.icon(it)) : null,
      h('span', { class: 'section-nav-title' }, it.title),
      it.locked ? h('span', { class: 'section-nav-mark' }, lockIcon()) : it.complete ? h('span', { class: 'section-nav-mark' }, '✓') : null,
    ),
    h(
      'span',
      { class: 'section-nav-sub' },
      h('span', { class: 'section-nav-stat' }, opts.statText(it)),
    ),
    h('span', { class: 'section-nav-bar' }, h('span', { class: 'section-nav-fill', style: `width: ${it.total > 0 ? (100 * it.got) / it.total : 0}%` })),
  );
  b.addEventListener('click', () => onPick(it.id));
  return b;
}

/** `list` はスクロールする一覧の箱。 */
export function createSectionNav(list: HTMLElement, opts: SectionNavOptions): SectionNav {
  const el = h('nav', { class: 'section-nav', 'aria-label': opts.ariaLabel });
  let active: number | undefined;
  let pinned: { id: number; scrollTop: number } | null = null;
  let frame = 0;

  // 見出しの位置(一覧の箱の中身の座標)
  const tops = (): { id: number; top: number }[] => {
    const base = list.getBoundingClientRect().top - list.scrollTop;
    return [...list.querySelectorAll<HTMLElement>(opts.headSelector)].map((head) => ({
      id: opts.idOfHead(head),
      top: head.getBoundingClientRect().top - base,
    }));
  };

  // 光る項目がバー(目次)の外に出たら、目次の中だけ動かす(一覧の箱は動かさない)
  const reveal = (item: HTMLElement): void => {
    const pad = 8;
    if (item.offsetLeft - pad < el.scrollLeft) el.scrollLeft = item.offsetLeft - pad;
    else if (item.offsetLeft + item.offsetWidth + pad > el.scrollLeft + el.clientWidth) el.scrollLeft = item.offsetLeft + item.offsetWidth + pad - el.clientWidth;
    if (item.offsetTop - pad < el.scrollTop) el.scrollTop = item.offsetTop - pad;
    else if (item.offsetTop + item.offsetHeight + pad > el.scrollTop + el.clientHeight) el.scrollTop = item.offsetTop + item.offsetHeight + pad - el.clientHeight;
  };

  const paintActive = (id: number | undefined): void => {
    const changed = id !== active;
    active = id;
    let current: HTMLElement | null = null;
    for (const b of el.querySelectorAll<HTMLElement>('.section-nav-item')) {
      const on = Number(b.dataset.sectionId) === id;
      b.classList.toggle('active', on);
      if (on) {
        b.setAttribute('aria-current', 'true');
        current = b;
      } else b.removeAttribute('aria-current');
    }
    if (changed && current) reveal(current);
  };

  const sync = (): void => {
    if (pinned && Math.abs(list.scrollTop - pinned.scrollTop) < 2) {
      paintActive(pinned.id);
      return;
    }
    pinned = null;
    // ふだんは箱の上 1/3。一番下の 1 画面分では、下まで行くと箱の下端まで広げる(短い最後の項目も光るように)
    const view = list.clientHeight;
    const rest = list.scrollHeight - view - list.scrollTop;
    const nearBottom = view > 0 ? Math.max(0, 1 - rest / view) : 0;
    paintActive(activeSectionId(tops(), list.scrollTop, view / 3 + ((2 * view) / 3) * nearBottom));
  };

  const onScroll = (): void => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      sync();
    });
  };
  list.addEventListener('scroll', onScroll, { passive: true });

  const pin = (id: number): void => {
    pinned = { id, scrollTop: list.scrollTop };
    paintActive(id);
  };

  // 押すと、その見出しが一覧の箱の上に来る位置へ(アニメーションなし)
  const jump = (id: number): void => {
    const t = tops().find((x) => x.id === id);
    if (!t) return;
    const padTop = parseFloat(getComputedStyle(list).paddingTop) || 0;
    list.scrollTo({ top: Math.max(0, t.top - padTop), behavior: 'instant' });
    pin(id);
  };

  const render = (items: readonly SectionNavItem[], total: SectionNavTotal): void => {
    el.replaceChildren(h('span', { class: 'section-nav-total', 'aria-label': total.label }, total.text), ...items.map((it) => itemButton(it, opts, jump)));
    const keep = active;
    active = undefined;
    paintActive(keep);
  };

  return {
    el,
    render,
    sync,
    pin,
    jump,
    destroy: () => {
      list.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    },
  };
}
