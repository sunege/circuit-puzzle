// ショップの「道具・飾り」の棚(T185)。キット(T286)・見た目・道具・飾りの見出しで品物のカードを並べる。
import { GOODS, KIT_PEN_ID, KIT_TRACER_ID } from '../../game/economy';
import type { GoodDef, GoodKind } from '../../game/economy';
import { activeLook, buyGood, resetLook, sellGood, setLook } from '../../game/goods';
import type { LookKind } from '../../game/goods';
import { deskIcon } from '../deskIcons';
import { h } from '../dom';
import { goodCardState } from '../shopGoodsModel';
import { updateSave } from '../state';
import type { AppStore } from '../state';
import { s } from '../board/svg';

export interface GoodsShelf {
  el: HTMLElement;
  render(): void;
}

/** 見た目の見本: 盤の色の四角に配線を 1 本(looks.css の data-look で変数を当てる)。 */
function swatch(good: GoodDef): SVGSVGElement {
  const dots = [12, 28, 44, 60].flatMap((x) => [10, 30].map((y) => s('circle', { class: 'good-swatch-dot', cx: String(x), cy: String(y), r: '1.6' })));
  return s(
    'svg',
    { class: 'good-swatch', 'data-look': good.id, viewBox: '0 0 72 40', 'aria-hidden': 'true' },
    s('rect', { class: 'good-swatch-board', x: '1', y: '1', width: '70', height: '38', rx: '5' }),
    ...dots,
    s('path', { class: 'good-swatch-wire', d: 'M12 30 V10 H60' }),
  );
}

/** トレーサーのキットの見本: 小さな画面に軸と、ダイオードの I-V の曲線(T295)。 */
function tracerSwatch(): SVGSVGElement {
  return s(
    'svg',
    { class: 'good-swatch good-kit-swatch', viewBox: '0 0 72 40', 'aria-hidden': 'true' },
    s('rect', { class: 'good-tracer-screen', x: '1', y: '1', width: '70', height: '38', rx: '5' }),
    s('path', { class: 'good-tracer-axis', d: 'M8 28 H64 M26 6 V34' }),
    s('path', { class: 'good-tracer-curve', d: 'M8 28 H28 C34 28 36 26 40 20 S48 10 62 8' }),
  );
}

/** お絵かきのキットの見本: 小さな画面に、星(ペンの既定の絵)の線(T300)。 */
function penSwatch(): SVGSVGElement {
  return s(
    'svg',
    { class: 'good-swatch good-kit-swatch', viewBox: '0 0 72 40', 'aria-hidden': 'true' },
    s('rect', { class: 'good-tracer-screen', x: '1', y: '1', width: '70', height: '38', rx: '5' }),
    s('path', { class: 'good-tracer-axis', d: 'M10 20 H62 M36 5 V35' }),
    s('path', { class: 'good-pen-star', d: 'M36 5 L45 31 L22 14 L50 14 L27 31 Z' }),
  );
}

/** キットの見本: 鍵盤の小さな絵(白鍵 6 つ・黒鍵 4 つ)。 */
function keyboardSwatch(): SVGSVGElement {
  const whites = [0, 1, 2, 3, 4, 5].map((i) => s('rect', { class: 'good-kit-white', x: String(2 + i * 11), y: '4', width: '11', height: '32', rx: '1.5' }));
  const blacks = [0, 1, 3, 4].map((i) => s('rect', { class: 'good-kit-black', x: String(9 + i * 11), y: '4', width: '7', height: '20', rx: '1' }));
  return s('svg', { class: 'good-swatch good-kit-swatch', viewBox: '0 0 72 40', 'aria-hidden': 'true' }, ...whites, ...blacks);
}

export function createGoodsShelf(store: AppStore): GoodsShelf {
  const update = (fn: Parameters<typeof updateSave>[1]): void => {
    try {
      updateSave(store, fn);
    } catch {
      /* 押せない状態で押されたら何もしない */
    }
  };

  const cards = GOODS.map((good) => {
    const lookKind: LookKind | null = good.kind === 'board' || good.kind === 'wire' ? good.kind : null;
    const main = h('button', { class: 'btn good-main', type: 'button' });
    const sellBtn = h('button', { class: 'good-sell', type: 'button' });
    const tag = h('span', { class: 'good-tag' }, '');
    const note = h('p', { class: 'good-note-warn' });
    main.addEventListener('click', () => {
      const st = goodCardState(store.getState().save, good);
      if (st.action === 'buy') update((sv) => buyGood(sv, good.id));
      else if (lookKind && st.action === 'use') update((sv) => setLook(sv, lookKind, good.id));
      else if (lookKind && st.action === 'using') update((sv) => setLook(sv, lookKind, undefined));
    });
    sellBtn.addEventListener('click', () => update((sv) => sellGood(sv, good.id)));
    const el = h(
      'article',
      { class: 'good-card', 'data-good': good.id },
      lookKind ? swatch(good) : good.kind === 'kit' ? (good.id === KIT_TRACER_ID ? tracerSwatch() : good.id === KIT_PEN_ID ? penSwatch() : keyboardSwatch()) : good.kind === 'desk' ? h('span', { class: 'good-desk-icon' }, deskIcon(good.id)) : null,
      h(
        'div',
        { class: 'good-text' },
        h('h3', { class: 'good-name' }, good.name),
        h('p', { class: 'good-desc' }, good.note),
        note,
      ),
      h('div', { class: 'good-actions' }, main, tag, sellBtn),
    );
    const render = (): void => {
      const st = goodCardState(store.getState().save, good);
      main.textContent = st.label;
      main.disabled = st.disabled;
      main.classList.toggle('btn-primary', st.action === 'buy' || st.action === 'use');
      if (st.action === 'using') main.setAttribute('aria-pressed', 'true');
      else main.removeAttribute('aria-pressed');
      main.title = st.action === 'using' ? '押すと元の見た目に戻す' : '';
      note.textContent = st.note ?? '';
      note.hidden = st.note === null;
      tag.textContent = st.tag ?? '';
      tag.hidden = st.tag === null;
      sellBtn.textContent = st.sell === null ? '' : `売る(+${st.sell})`;
      sellBtn.hidden = st.sell === null;
      el.classList.toggle('using', st.action === 'using');
    };
    return { good, el, render };
  });

  const reset = h('button', { class: 'good-reset', type: 'button' }, '元の見た目に戻す');
  reset.addEventListener('click', () => update(resetLook));

  const section = (kind: GoodKind | 'look', title: string, extra?: HTMLElement): HTMLElement => {
    const items = cards.filter((c) => (kind === 'look' ? c.good.kind === 'board' || c.good.kind === 'wire' : c.good.kind === kind));
    return h(
      'section',
      { class: 'goods-section', 'data-kind': kind },
      h('div', { class: 'goods-head' }, h('h2', { class: 'goods-title' }, title), extra ?? null),
      items.length > 0 ? h('div', { class: 'goods-list' }, ...items.map((c) => c.el)) : h('p', { class: 'goods-empty' }, '準備中'),
    );
  };

  const el = h('div', { class: 'goods-shelf' }, section('kit', 'キット'), section('look', '見た目', reset), section('tool', '道具'), section('desk', '飾り'));

  return {
    el,
    render(): void {
      const look = activeLook(store.getState().save);
      reset.disabled = look.board === undefined && look.wire === undefined;
      for (const c of cards) c.render();
    },
  };
}
