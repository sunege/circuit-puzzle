// 面の一覧のワールドの目次(T235)。広い画面では一覧の左の縦の目次、狭い画面では一覧の上の横のバー(切り替えは CSS だけ)。
import type { SaveData } from '../../game/progress';
import { allStages } from '../../stages';
import { groupByWorld } from '../../stages/worlds';
import { h } from '../dom';
import { activeWorldId, totalStars, worldNavItems, worldStarsText } from '../worldNav';
import type { WorldNavItem } from '../worldNav';

export interface WorldNav {
  el: HTMLElement;
  /** セーブから項目を描き直す(光る項目とバーの位置は保つ)。 */
  render(save: SaveData): void;
  /** 一覧の箱の位置から、光る項目を合わせ直す。 */
  sync(): void;
  /** 一覧を動かしたあと、利用者がスクロールするまでこのワールドを光らせる(短いワールドが上まで来ないときのため)。 */
  pin(worldId: number): void;
  destroy(): void;
}

function itemLabel(it: WorldNavItem): string {
  const mark = it.locked ? '(鍵)' : it.complete ? '(全部取った)' : '';
  return `ワールド ${it.id} ${it.title} ${it.range} ${worldStarsText(it)}${mark}`;
}

function itemButton(it: WorldNavItem, onPick: (id: number) => void): HTMLButtonElement {
  const cls = ['world-nav-item', it.complete ? 'complete' : '', it.locked ? 'locked' : ''].filter(Boolean).join(' ');
  const label = itemLabel(it);
  const b = h(
    'button',
    { class: cls, type: 'button', 'data-world-id': String(it.id), title: label, 'aria-label': label },
    h(
      'span',
      { class: 'world-nav-line' },
      h('span', { class: 'world-nav-no' }, String(it.id)),
      h('span', { class: 'world-nav-title' }, it.title),
      it.locked ? h('span', { class: 'world-nav-mark' }, '🔒') : it.complete ? h('span', { class: 'world-nav-mark' }, '✓') : null,
    ),
    h(
      'span',
      { class: 'world-nav-sub' },
      h('span', { class: 'world-nav-range' }, it.range),
      h('span', { class: 'world-nav-stars' }, worldStarsText(it)),
    ),
    h('span', { class: 'world-nav-bar' }, h('span', { class: 'world-nav-fill', style: `width: ${it.total > 0 ? (100 * it.got) / it.total : 0}%` })),
  );
  b.addEventListener('click', () => onPick(it.id));
  return b;
}

/** `list` はスクロールする一覧の箱(見出しは `#world-N`)。 */
export function createWorldNav(list: HTMLElement): WorldNav {
  const el = h('nav', { class: 'world-nav', 'aria-label': 'ワールドの目次' });
  let active: number | undefined;
  let pinned: { id: number; scrollTop: number } | null = null;
  let frame = 0;

  // 見出しの位置(一覧の箱の中身の座標)
  const tops = (): { id: number; top: number }[] => {
    const base = list.getBoundingClientRect().top - list.scrollTop;
    return [...list.querySelectorAll<HTMLElement>('.stage-world-head[id^="world-"]')].map((head) => ({
      id: Number(head.id.slice('world-'.length)),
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
    for (const b of el.querySelectorAll<HTMLElement>('.world-nav-item')) {
      const on = Number(b.dataset.worldId) === id;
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
    // ふだんは箱の上 1/3。一番下の 1 画面分では、下まで行くと箱の下端まで広げる(短い最後のワールドも光るように)
    const view = list.clientHeight;
    const rest = list.scrollHeight - view - list.scrollTop;
    const nearBottom = view > 0 ? Math.max(0, 1 - rest / view) : 0;
    paintActive(activeWorldId(tops(), list.scrollTop, view / 3 + ((2 * view) / 3) * nearBottom));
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

  // 押すと、そのワールドの見出しが一覧の箱の上に来る位置へ(アニメーションなし)
  const jump = (id: number): void => {
    const t = tops().find((x) => x.id === id);
    if (!t) return;
    const padTop = parseFloat(getComputedStyle(list).paddingTop) || 0;
    list.scrollTo({ top: Math.max(0, t.top - padTop), behavior: 'instant' });
    pin(id);
  };

  const render = (save: SaveData): void => {
    const items = worldNavItems(save, groupByWorld(allStages()));
    const sum = totalStars(items);
    el.replaceChildren(
      h('span', { class: 'world-nav-total', 'aria-label': `星の合計 ${sum.got} / ${sum.total}` }, worldStarsText(sum)),
      ...items.map((it) => itemButton(it, jump)),
    );
    const keep = active;
    active = undefined;
    paintActive(keep);
  };

  return {
    el,
    render,
    sync,
    pin,
    destroy: () => {
      list.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    },
  };
}
