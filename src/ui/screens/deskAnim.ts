// 動く机の飾りの「絵の動き」(T301)。飾りのボタンに付き、`DeskView`(純粋な状態)を絵に当て、`DeskEvent` で動きを始める。
// 動きは styles/deskPlay.css の CSS アニメーション(`a-*` の class を付け直して始める)。動きを減らす設定では CSS が色だけにする。
// 湯気・煙・しずくのようにはみ出す効果は、ボタンの中の重ねる層 `span.desk-fx`(pointer-events: none)に置く。
// T302 は、飾りごとの作り方を `MAKERS` に足す。
import { h } from '../dom';
import { deskPlantIcon } from '../deskIcons';
import type { DeskEvent, DeskView } from '../deskPlay';

export interface ItemAnim {
  /** 見た目を今の状態に合わせる(押したあと・時間で変わったとき)。 */
  sync(view: DeskView): void;
  /** 押して起きたことの動きを始める(sync のあとに呼ぶ)。 */
  play(event: DeskEvent, view: DeskView): void;
  /** 動いている最中のタイマーを止める。 */
  destroy(): void;
}

/** 動きを始め直す(class を外し、レイアウトを確定させてから付ける)。 */
export function kick(el: Element, cls: string): void {
  el.classList.remove(cls);
  void el.getBoundingClientRect();
  el.classList.add(cls);
}

const fxSpan = (cls: string): HTMLSpanElement => h('span', { class: cls });

interface Parts {
  /** 絵(植物は段が変わると作り直す)。 */
  icon(): SVGSVGElement;
  fx: HTMLElement;
  timers: number[];
}

type Maker = (parts: Parts) => ItemAnim;

// ---- マグカップ ----

const FILL_TOP = 13;
const FILL_FULL_H = 21;

const mugAnim: Maker = ({ icon, fx, timers }) => {
  const pour = fxSpan('fx-pour');
  fx.append(pour);
  const fill = (): SVGElement | null => icon().querySelector('[data-part="mug-fill"]');
  const shine = (): SVGElement | null => icon().querySelector('.dp-shine');
  let tweening = false;
  const setFill = (level: number): void => {
    const hgt = (FILL_FULL_H * level) / 5;
    const el = fill();
    el?.setAttribute('y', String(FILL_TOP + FILL_FULL_H - hgt));
    el?.setAttribute('height', String(hgt));
    if (el) el.style.display = level === 0 ? 'none' : '';
    if (shine()) shine()?.setAttribute('visibility', level >= 4 ? 'visible' : 'hidden');
  };
  return {
    sync: (view) => {
      icon().classList.toggle('is-cold', !view.mug.hot);
      if (!tweening) setFill(view.mug.level);
    },
    play: (event) => {
      if (event === 'mug-sip' || event === 'mug-empty') kick(icon(), 'a-sip');
      if (event === 'mug-refill') {
        kick(pour, 'go');
        // 上から注がれて 1/5 ずつ満ちる
        tweening = true;
        setFill(0);
        for (let i = 1; i <= 5; i++) timers.push(window.setTimeout(() => {
          setFill(i);
          if (i === 5) tweening = false;
        }, 120 * i + 150));
      }
    },
    destroy: () => {
      tweening = false;
    },
  };
};

// ---- 観葉植物 ----

const plantAnim: Maker = ({ icon, fx }) => {
  fx.append(fxSpan('fx-drop d1'), fxSpan('fx-drop d2'), fxSpan('fx-drop d3'));
  let stage = 1;
  let wilted = false;
  const setStage = (next: number): void => {
    if (next === stage) return;
    stage = next;
    const fresh = deskPlantIcon(next);
    fresh.classList.toggle('is-wilt', wilted);
    icon().replaceWith(fresh);
  };
  return {
    sync: (view) => {
      wilted = view.plant.wilted;
      setStage(view.plant.stage);
      icon().classList.toggle('is-wilt', wilted);
    },
    play: (event) => {
      if (event === 'plant-water' || event === 'plant-wilt') {
        kick(fx, 'go');
        if (event === 'plant-water') kick(icon(), 'a-sway');
      }
      if (event === 'plant-wilted') kick(icon(), 'a-shiver');
    },
    destroy: () => undefined,
  };
};

// ---- はんだごて ----

const ironAnim: Maker = ({ icon, fx }) => {
  fx.append(fxSpan('fx-smoke s1'), fxSpan('fx-smoke s2'), fxSpan('fx-smoke s3'), fxSpan('fx-puff'));
  return {
    sync: (view) => {
      icon().dataset.level = String(view.iron.level);
      fx.dataset.level = String(view.iron.level);
    },
    play: (event) => {
      if (event === 'iron-sizzle') {
        kick(fx, 'puff');
        kick(icon(), 'a-shake');
      }
      if (event === 'iron-heat') kick(icon(), 'a-nudge');
    },
    destroy: () => undefined,
  };
};

// ---- ブレッドボード ----

const boardAnim: Maker = ({ icon }) => {
  const led = (i: number): SVGElement | null => icon().querySelector(`.dp-led[data-slot="${i}"]`);
  return {
    sync: (view) => {
      for (let i = 0; i < 5; i++) led(i)?.classList.toggle('on', i < view.board.leds);
      const svg = icon();
      if (view.board.flowing && !svg.classList.contains('is-flow')) kick(svg, 'is-flow');
      else if (!view.board.flowing) svg.classList.remove('is-flow');
    },
    play: (event, view) => {
      if (event === 'board-led' || event === 'board-flow') {
        const el = led(view.board.leds - 1);
        if (el) kick(el, 'a-in');
      }
    },
    destroy: () => undefined,
  };
};

const MAKERS: Record<string, Maker> = {
  'desk-mug': mugAnim,
  'desk-plant': plantAnim,
  'desk-iron': ironAnim,
  'desk-breadboard': boardAnim,
};

/** 飾りのボタン(中に `svg.desk-icon` がある)に動きを付ける。まだ動かない飾りは null。 */
export function createItemAnim(id: string, btn: HTMLElement): ItemAnim | null {
  const make = MAKERS[id];
  const first = btn.querySelector('svg.desk-icon');
  if (!make || !(first instanceof SVGSVGElement)) return null;
  const fx = h('span', { class: 'desk-fx', 'aria-hidden': 'true' });
  btn.append(fx);
  const timers: number[] = [];
  const anim = make({
    icon: () => {
      const cur = btn.querySelector('svg.desk-icon');
      return cur instanceof SVGSVGElement ? cur : first;
    },
    fx,
    timers,
  });
  return {
    sync: anim.sync,
    play: anim.play,
    destroy: () => {
      for (const t of timers) window.clearTimeout(t);
      anim.destroy();
    },
  };
}
