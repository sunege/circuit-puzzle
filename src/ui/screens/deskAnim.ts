// 動く机の飾りの「絵の動き」(T301)。飾りのボタンに付き、`DeskView`(純粋な状態)を絵に当て、`DeskEvent` で動きを始める。
// 動きは styles/deskPlay.css・deskPlayMore.css の CSS アニメーション(`a-*` の class を付け直して始める)。動きを減らす設定では CSS が色だけにする。
// 湯気・煙・しずくのようにはみ出す効果は、ボタンの中の重ねる層 `span.desk-fx`(pointer-events: none)に置く。
// 真空管・オシロ・トロフィー・テスターは deskAnimMore.ts。
import { h } from '../dom';
import { deskPlantIcon } from '../deskIcons';
import { MORE_MAKERS } from './deskAnimMore';
import { flash, kick } from './deskAnimParts';
import type { ItemAnim, Maker, Parts } from './deskAnimParts';

export type { ItemAnim } from './deskAnimParts';

const fxSpan = (cls: string): HTMLSpanElement => h('span', { class: cls });

// ---- マグカップ ----

const FILL_TOP = 13;
const FILL_FULL_H = 21;

const mugAnim: Maker = (parts) => {
  const { icon, fx, timers } = parts;
  const pour = fxSpan('fx-pour');
  const spill = fxSpan('fx-spill');
  fx.append(pour, spill);
  const fill = (): SVGElement | null => icon().querySelector('[data-part="mug-fill"]');
  const shine = (): SVGElement | null => icon().querySelector('.dp-shine');
  let tweening = false;
  let pouring: number[] = [];
  const stopPouring = (): void => {
    for (const t of pouring) window.clearTimeout(t);
    pouring = [];
    tweening = false;
  };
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
        for (let i = 1; i <= 5; i++) pouring.push(window.setTimeout(() => {
          setFill(i);
          if (i === 5) tweening = false;
        }, 120 * i + 150));
        timers.push(...pouring);
      }
    },
    // 倒れてこぼれる
    chain: (ms) => {
      stopPouring();
      flash(parts, icon(), 'a-spill', ms);
      flash(parts, spill, 'go', ms);
      timers.push(window.setTimeout(() => setFill(0), 250));
    },
    destroy: stopPouring,
  };
};

// ---- 観葉植物 ----

const plantAnim: Maker = (parts) => {
  const { icon, fx } = parts;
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
    // ぴょこんと伸びる
    chain: (ms) => flash(parts, icon(), 'a-boing', ms),
    destroy: () => undefined,
  };
};

// ---- はんだごて ----

const ironAnim: Maker = (parts) => {
  const { icon, fx } = parts;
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
    // いちばん熱くなって煙
    chain: (ms) => {
      icon().dataset.level = '3';
      fx.dataset.level = '3';
      flash(parts, fx, 'puff', ms);
      flash(parts, icon(), 'a-shake', ms);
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
    // 5 本がささって流れる
    chain: () => {
      for (let i = 0; i < 5; i++) led(i)?.classList.add('on');
      kick(icon(), 'is-flow');
    },
    destroy: () => undefined,
  };
};

const MAKERS: Record<string, Maker> = {
  'desk-mug': mugAnim,
  'desk-plant': plantAnim,
  'desk-iron': ironAnim,
  'desk-breadboard': boardAnim,
  ...MORE_MAKERS,
};

/** 飾りのボタン(中に `svg.desk-icon` がある)に動きを付ける。まだ動かない飾りは null。 */
export function createItemAnim(id: string, btn: HTMLElement): ItemAnim | null {
  const make = MAKERS[id];
  const first = btn.querySelector('svg.desk-icon');
  if (!make || !(first instanceof SVGSVGElement)) return null;
  const fx = h('span', { class: 'desk-fx', 'aria-hidden': 'true' });
  btn.append(fx);
  const timers: number[] = [];
  const parts: Parts = {
    btn,
    icon: () => {
      const cur = btn.querySelector('svg.desk-icon');
      return cur instanceof SVGSVGElement ? cur : first;
    },
    fx,
    timers,
  };
  const anim = make(parts);
  return {
    ...anim,
    destroy: () => {
      for (const t of timers) window.clearTimeout(t);
      anim.destroy();
    },
  };
}
