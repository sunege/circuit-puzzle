// ホームの作業机(T186)。買った飾りを GOODS の順に並べ、押すと名前と一言をポップオーバーで出す。
// 狭い画面ではタブの下の横長の帯。一覧の両脇が空く PC 幅(DESK_SIDE_QUERY)では、左右の縦の棚に分けて置く。
import type { GoodDef } from '../../game/economy';
import type { SaveData } from '../../game/progress';
import { LAB_STAGE_ID } from '../../stages/lab';
import { deskIcon, deskSynthIcon } from '../deskIcons';
import { deskHasSynth, deskItems, synthEntry } from '../deskModel';
import { h } from '../dom';
import { isDeskSide, onDeskSideChange } from '../layout';
import { openPopover } from '../popover';
import type { Popover } from '../popover';
import { gotoShop, gotoStage } from '../state';
import type { AppStore } from '../state';
import { pickLabExample } from './labExamples';

export interface Desk {
  el: HTMLElement;
  render(save: SaveData): void;
  /** 開いている一言を閉じる。 */
  close(): void;
  /** 画面を離れるとき: 一言を閉じ、幅の条件の購読をやめる。 */
  destroy(): void;
}

/** host はポップオーバーを置く箱(position: relative の画面)。 */
export function createDesk(store: AppStore, host: () => HTMLElement): Desk {
  // 帯では 2 つの棚は display: contents で 1 列に並び、両脇では左右の棚になる
  const left = h('div', { class: 'desk-shelf left' });
  const right = h('div', { class: 'desk-shelf right' });
  const items = h('div', { class: 'desk-items' }, left, right);
  const count = h('span', { class: 'desk-count' });
  const el = h('section', { class: 'desk', 'aria-label': '作業机' }, items, count);

  const empty = h('button', { class: 'desk-empty', type: 'button' }, 'ショップの「道具・飾り」で、机に飾る物を買えます');
  empty.addEventListener('click', () => gotoShop(store));

  let pop: Popover | null = null;
  let popId: string | null = null;
  const close = (): void => {
    pop?.close();
  };

  const openFact = (good: GoodDef, btn: HTMLElement): void => {
    const same = popId === good.id;
    close();
    if (same) return; // もう一度押すと閉じる
    popId = good.id;
    // 両脇の棚は一覧の外にあるので、画面全体に広がる机そのものに置く
    const box = isDeskSide() ? el : host();
    pop = openPopover(box, () => btn.getBoundingClientRect(), h('p', { class: 'desk-fact' }, good.fact ?? good.note), {
      title: good.name,
      className: 'desk-popover',
      width: 280,
      ignoreOutside: (t) => items.contains(t),
      onClose: () => {
        pop = null;
        popId = null;
      },
    });
  };

  const itemButton = (good: GoodDef): HTMLElement => {
    const btn = h('button', { class: 'desk-item', type: 'button', 'aria-label': good.name, title: good.name }, deskIcon(good.id));
    btn.addEventListener('click', () => openFact(good, btn));
    return btn;
  };

  // 机のシンセサイザー: 押すと実験室で弾ける(盤に鍵盤があればそのまま、なければ先頭の完成品を開く)
  const synthButton = (): HTMLElement => {
    const label = 'シンセサイザーを弾く';
    const btn = h('button', { class: 'desk-item desk-synth', type: 'button', 'aria-label': label, title: label, 'data-action': 'desk-synth' }, deskSynthIcon());
    btn.addEventListener('click', () => {
      close();
      const entry = synthEntry(store.getState().save);
      if (entry.kind === 'lab') gotoStage(store, LAB_STAGE_ID);
      else void pickLabExample(store, host(), entry.key);
    });
    return btn;
  };

  let shown: string | null = null; // 並べている飾りの id(同じなら描き直さない)
  const render = (save: SaveData): void => {
    const view = deskItems(save);
    const synth = deskHasSynth(save);
    const key = view.items.map((g) => g.id).join(',') + (synth ? ',synth' : '');
    if (key === shown) return;
    shown = key;
    // 開いている一言は、描き直したボタンの位置に置き直せないので閉じる
    close();
    const buttons = [...view.items.map(itemButton), ...(synth ? [synthButton()] : [])];
    const half = Math.ceil(buttons.length / 2); // 前半を左の棚、後半を右の棚
    if (buttons.length === 0) left.replaceChildren(empty);
    else left.replaceChildren(...buttons.slice(0, half));
    right.replaceChildren(...buttons.slice(half));
    count.textContent = view.countText;
    el.classList.toggle('empty', buttons.length === 0);
  };
  render(store.getState().save);

  // 帯と棚が入れ替わると一言の置き場所が変わるので閉じる
  const stopSide = onDeskSideChange(close);

  return {
    el,
    render,
    close,
    destroy: () => {
      close();
      stopSide();
    },
  };
}
