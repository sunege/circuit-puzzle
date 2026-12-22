// ホームの作業机(T186・T301・T302)。買った飾りを GOODS の順に並べ、押すと動いて鳴り、名前と一言をポップオーバーで出す。
// 狭い画面では一覧の先頭の横長の帯(一覧と一緒に流れる)。一覧の両脇が空く PC 幅(DESK_SIDE_QUERY)では、左右の縦の棚に分けて置く。
// 飾りの状態は純粋な `deskPlay.ts`、絵の動きは `deskAnim.ts`、音は `deskSound.ts`。
// テスターで測る隠し要素(T303)は `deskTester.ts`(純粋)と `deskTesterPop.ts`(液晶と置き場所)。
// オシロのポップオーバーの「テニスで遊ぶ」(T304)は `tennis.ts`(画面)と `tennisModel.ts`(純粋な模型)。
import type { GoodDef } from '../../game/economy';
import { isDeskMuted, setDeskMuted } from '../../game/deskSave';
import type { SaveData } from '../../game/progress';
import { deskIcon, deskKitIcon, speakerIcon } from '../deskIcons';
import { CHAIN_MS } from '../deskChain';
import { DESK_GOODS, clearedProgress, deskItems, deskKits } from '../deskModel';
import type { DeskKit } from '../deskModel';
import { chainSchedule, chaining, createDeskPlay, deskLine, deskView, nextChangeAt, pressDesk } from '../deskPlay';
import type { DeskEvent, DeskProgress } from '../deskPlay';
import { chainSound, createDeskSound, soundForEvent } from '../deskSound';
import { TESTER_ID, cancelMeasuring, pressTester } from '../deskTester';
import { h } from '../dom';
import { isDeskSide, onDeskSideChange } from '../layout';
import { openPopover } from '../popover';
import type { AnchorRect, Popover } from '../popover';
import { gotoLabExamples, gotoShop, updateSave } from '../state';
import type { AppStore } from '../state';
import { watchOverflow, wheelToHorizontal } from '../trayScroll';
import { createItemAnim } from './deskAnim';
import { openTennis } from './tennis';
import type { TennisGame } from './tennis';
import type { ItemAnim } from './deskAnim';
import { TESTER_POP_WIDTH, createTesterBody, testerAnchor } from './deskTesterPop';
import type { TesterBody } from './deskTesterPop';

const SCOPE_ID = 'desk-scope';

export interface Desk {
  el: HTMLElement;
  render(save: SaveData): void;
  /** 開いている一言を閉じる。 */
  close(): void;
  /** 画面を離れるとき: 一言を閉じ、タイマー・音・幅の条件の購読をやめる。 */
  destroy(): void;
}

/** host はポップオーバーを置く箱(position: relative の画面)。scroller は机を入れるスクロールの箱(面の一覧)。 */
export function createDesk(store: AppStore, host: () => HTMLElement, scroller: HTMLElement): Desk {
  // 帯では 2 つの棚は display: contents で 1 列に並び、両脇では左右の棚になる
  const left = h('div', { class: 'desk-shelf left' });
  const right = h('div', { class: 'desk-shelf right' });
  const items = h('div', { class: 'desk-items' }, left, right);
  const mute = h('button', { class: 'desk-mute', type: 'button' });
  const meta = h('div', { class: 'desk-meta' }, mute);
  const el = h('section', { class: 'desk', 'aria-label': '作業机' }, items, meta);

  const empty = h('button', { class: 'desk-empty', type: 'button' }, 'ショップの「道具・飾り」で、机に飾る物を買えます');
  empty.addEventListener('click', () => gotoShop(store));

  // その場かぎりの飾りの状態・音・クリア数(植物の育ち)
  const play = createDeskPlay(Date.now());
  const sound = createDeskSound();
  let progress: DeskProgress = { cleared: 0, total: 0 };
  const anims = new Map<string, ItemAnim>();

  // 帯では 1 段で横スクロール: 続きがある端をぼかし、開いている一言はボタンに付いていく
  wheelToHorizontal(items);
  const overflow = watchOverflow(items);
  items.addEventListener('scroll', () => pop?.reposition(), { passive: true });

  // 帯は一覧と一緒に流れるので、一言も付いていく。帯が見えなくなったら閉じる
  const onListScroll = (): void => {
    if (!pop || isDeskSide()) return;
    if (items.getBoundingClientRect().bottom <= scroller.getBoundingClientRect().top) close();
    else pop.reposition();
  };
  scroller.addEventListener('scroll', onListScroll, { passive: true });

  let pop: Popover | null = null;
  let popId: string | null = null;
  let stateEl: HTMLElement | null = null; // ポップオーバーの「様子の行」
  const close = (): void => {
    pop?.close();
  };

  const syncAll = (now: number): void => {
    const view = deskView(play, now, progress);
    for (const anim of anims.values()) anim.sync(view);
  };

  // 時間で変わる分(冷める・しおれが戻る・流れ終わる)は、次に変わる時刻にだけ見直す。何もなければ回さない
  let timer = 0;
  const schedule = (): void => {
    window.clearTimeout(timer);
    const now = Date.now();
    const at = nextChangeAt(play, now);
    if (at === null) return;
    timer = window.setTimeout(() => {
      const t = Date.now();
      syncAll(t);
      if (popId && stateEl) stateEl.textContent = deskLine(popId, play, t, progress) ?? stateEl.textContent;
      schedule();
    }, Math.max(20, at - now + 5));
  };

  // テスターの測るモード: 出入りで十字のカーソル(.desk.measuring)を付け外しする
  let testerBody: TesterBody | null = null;
  const stopMeasuring = (): void => {
    cancelMeasuring(play);
    el.classList.remove('measuring');
  };

  const openPop = (good: GoodDef, anchor: () => AnchorRect, body: HTMLElement, width: number): void => {
    popId = good.id;
    // 両脇の棚は一覧の外にあるので、画面全体に広がる机そのものに置く
    pop = openPopover(isDeskSide() ? el : host(), anchor, body, {
      title: good.name,
      className: 'desk-popover',
      width,
      ignoreOutside: (t) => items.contains(t),
      onClose: () => {
        pop = null;
        popId = null;
        stateEl = null;
        testerBody = null;
        stopMeasuring(); // 外を押す・Esc・✕ で測るのをやめる
      },
    });
  };

  // オシロのポップオーバーの「🎾 テニスで遊ぶ」: ポップオーバーを閉じてテニスを開く(閉じたら止まる)
  let tennis: TennisGame | null = null;
  const tennisButton = (): HTMLElement => {
    const btn = h('button', { class: 'btn desk-tennis', type: 'button', 'data-action': 'desk-tennis' }, '🎾 テニスで遊ぶ');
    btn.addEventListener('click', () => {
      close();
      tennis?.close();
      tennis = openTennis({ store, sound, onClose: () => (tennis = null) });
    });
    return btn;
  };

  const openFact = (good: GoodDef, btn: HTMLElement, line: string | null): void => {
    const same = popId === good.id;
    if (same && line !== null && stateEl) {
      stateEl.textContent = line; // 動く飾りは、続けて押しても閉じず様子の行だけ書き換える
      return;
    }
    close();
    if (same) return; // 動かない飾りは、もう一度押すと閉じる
    const state = line === null ? null : h('p', { class: 'desk-state', 'aria-live': 'polite' }, line);
    const body = h('div', {}, h('p', { class: 'desk-fact' }, good.fact ?? good.note), state, good.id === SCOPE_ID ? tennisButton() : null);
    openPop(good, () => btn.getBoundingClientRect(), body, 280);
    stateEl = state;
  };

  /** 押して起きたことの動きと音。 */
  const animate = (id: string, event: DeskEvent, now: number): void => {
    syncAll(now);
    const view = deskView(play, now, progress);
    anims.get(id)?.play(event, view);
    const snd = soundForEvent(event, view);
    if (snd) sound.play(snd.name, snd.arg);
  };

  const startMeasuring = (good: GoodDef, btn: HTMLElement, now: number): void => {
    close(); // 閉じると測るモードも抜けるので、入る前に閉じる
    if (!pressTester(play, TESTER_ID, now, progress)) return;
    const body = createTesterBody();
    body.say('測る物を押してください');
    testerBody = body;
    openPop(good, () => testerAnchor(btn, items, isDeskSide()), body.el, TESTER_POP_WIDTH);
    el.classList.add('measuring');
    animate(TESTER_ID, 'tester-on', now);
  };

  /** 測るモードで飾り・キットを押した: 相手は動かさず、テスターに読みを出して抜ける。 */
  const measure = (targetId: string, now: number): void => {
    const res = pressTester(play, targetId, now, progress);
    el.classList.remove('measuring');
    if (res?.kind === 'self') testerBody?.say('自分は測れません');
    if (res?.kind === 'read') {
      testerBody?.show(res.reading);
      animate(TESTER_ID, 'tester-read', now);
    }
    pop?.reposition(); // 中身の高さが変わる
  };

  // 連鎖(8 つそろってトロフィーを押す): 番の来た飾りを順に動かし、終わったら様子を戻してから一言を出す
  let chainTimers: number[] = [];
  const stopChain = (): void => {
    for (const t of chainTimers) window.clearTimeout(t);
    chainTimers = [];
    el.classList.remove('chaining');
  };
  const runChain = (good: GoodDef, btn: HTMLElement, now: number): void => {
    close();
    sound.stop('hum');
    el.classList.add('chaining');
    syncAll(now);
    chainTimers = chainSchedule(play, now).map((step) =>
      window.setTimeout(() => {
        anims.get(step.id)?.chain(CHAIN_MS - (step.at - now));
        const snd = chainSound(step.id);
        if (snd) sound.play(snd.name, snd.arg);
      }, step.at - now),
    );
    chainTimers.push(
      window.setTimeout(() => {
        stopChain();
        syncAll(Date.now());
        openFact(good, btn, '連鎖！');
      }, CHAIN_MS + 20),
    );
    schedule();
  };

  const press = (good: GoodDef, btn: HTMLElement): void => {
    const now = Date.now();
    if (chaining(play, now)) return; // 連鎖の途中は何も起きない
    if (play.tester.measuring) {
      measure(good.id, now);
      return;
    }
    if (good.id === TESTER_ID) {
      startMeasuring(good, btn, now);
      return;
    }
    // 長押し(トロフィーが回る)のあとの click は、押した扱いにせず一言だけ出す
    if (anims.get(good.id)?.consumeHold?.()) {
      openFact(good, btn, deskLine(good.id, play, now, progress));
      return;
    }
    const res = pressDesk(good.id, play, now, progress);
    if (res?.event === 'chain-start') {
      runChain(good, btn, now);
      return;
    }
    let line: string | null = null;
    if (res) {
      line = res.line;
      animate(good.id, res.event, now);
      schedule();
    }
    openFact(good, btn, line);
  };

  const itemButton = (good: GoodDef): HTMLElement => {
    const btn = h('button', { class: 'desk-item', type: 'button', 'aria-label': good.name, title: good.name }, deskIcon(good.id));
    const anim = createItemAnim(good.id, btn);
    if (anim) anims.set(good.id, anim);
    btn.addEventListener('click', () => press(good, btn));
    return btn;
  };

  // 机のキット: 押すと回路例のそのキットの欄へ(実験室の盤には触らない)
  const kitButton = (kit: DeskKit): HTMLElement => {
    const btn = h('button', { class: 'desk-item desk-kit', type: 'button', 'aria-label': kit.label, title: kit.label, 'data-action': kit.id }, deskKitIcon(kit.id));
    btn.addEventListener('click', () => {
      if (play.tester.measuring) {
        measure(kit.id, Date.now()); // 測るときは回路例へ飛ばない
        return;
      }
      close();
      gotoLabExamples(store, kit.groupId);
    });
    return btn;
  };

  // 効果音のスピーカー(飾りが 1 つもないときは出さない)。押すと消す・戻す(保存する)
  const paintMute = (muted: boolean): void => {
    mute.replaceChildren(speakerIcon(muted));
    mute.setAttribute('aria-label', muted ? '効果音を出す' : '効果音を消す');
    mute.title = muted ? '効果音を出す' : '効果音を消す';
    mute.setAttribute('aria-pressed', String(muted));
  };
  mute.addEventListener('click', () => updateSave(store, (s) => setDeskMuted(s, !isDeskMuted(s))));

  let shown: string | null = null; // 並べている飾りの id(同じなら描き直さない)
  const render = (save: SaveData): void => {
    const muted = isDeskMuted(save);
    sound.setMuted(muted);
    paintMute(muted);
    const owned = deskItems(save);
    progress = { ...clearedProgress(save), tennisBest: save.desk?.tennisBest, full: owned.length === DESK_GOODS.length };
    mute.hidden = owned.length === 0;
    const kits = deskKits(save);
    const key = [...owned, ...kits].map((g) => g.id).join(',');
    if (key === shown) {
      syncAll(Date.now()); // クリア数が変わると植物の段が変わる
      return;
    }
    shown = key;
    // 開いている一言は、描き直したボタンの位置に置き直せないので閉じる
    close();
    stopChain();
    for (const anim of anims.values()) anim.destroy();
    anims.clear();
    const buttons = [...owned.map(itemButton), ...kits.map(kitButton)];
    const half = Math.ceil(buttons.length / 2); // 前半を左の棚、後半を右の棚
    if (buttons.length === 0) left.replaceChildren(empty);
    else left.replaceChildren(...buttons.slice(0, half));
    right.replaceChildren(...buttons.slice(half));
    el.classList.toggle('empty', buttons.length === 0);
    syncAll(Date.now());
    schedule();
    overflow.refresh();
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
      scroller.removeEventListener('scroll', onListScroll);
      overflow.destroy();
      window.clearTimeout(timer);
      stopChain();
      tennis?.close();
      for (const anim of anims.values()) anim.destroy();
      anims.clear();
      sound.close();
    },
  };
}
