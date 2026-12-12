// テスター・真空管・オシロスコープ・金のトロフィーの絵の動き(T302)。
import { lissajousPath } from '../deskIcons';
import { flash, kick, reducedMotion } from './deskAnimParts';
import type { Maker } from './deskAnimParts';
import { screenConfetti, smallConfetti } from './deskConfetti';

/** これ以上押し続けると、トロフィーが回る。 */
const HOLD_MS = 500;
/** リサジューの位相が 1 回りする時間(ms)。 */
const LISS_TURN_MS = 2_000;
const SHINE_MS = 900;
const SWING_MS = 900;

/** テスター: 測るモードに入る・読むときと、連鎖で針が振れる。 */
const testerAnim: Maker = (parts) => {
  const swing = (ms: number): void => flash(parts, parts.icon(), 'a-swing', ms);
  return {
    sync: () => undefined,
    play: (event) => {
      if (event === 'tester-on' || event === 'tester-read') swing(SWING_MS);
    },
    chain: swing,
    destroy: () => undefined,
  };
};

const tubeAnim: Maker = (parts) => {
  const { icon } = parts;
  return {
    sync: (view) => {
      icon().dataset.tube = view.tube.phase;
      icon().classList.toggle('is-distort', view.tube.distort);
    },
    play: (event) => {
      if (event === 'tube-tap') kick(icon(), 'a-nudge');
    },
    chain: () => {
      icon().dataset.tube = 'lit';
    },
    destroy: () => undefined,
  };
};

const scopeAnim: Maker = (parts) => {
  const { icon } = parts;
  let ratio: readonly [number, number] = [1, 1];
  let spinning = false;
  let startedAt = 0;
  let raf = 0;
  const draw = (phase: number): void => {
    icon().querySelector('.dp-liss')?.setAttribute('d', lissajousPath(ratio[0], ratio[1], phase));
  };
  const frame = (t: number): void => {
    draw(((t - startedAt) / LISS_TURN_MS) * 2 * Math.PI);
    raf = window.requestAnimationFrame(frame);
  };
  const stop = (): void => {
    spinning = false;
    window.cancelAnimationFrame(raf);
  };
  return {
    sync: (view) => {
      ratio = view.scope.ratio;
      icon().classList.toggle('is-spin', view.scope.spinning);
      if (!view.scope.spinning) stop();
      else if (reducedMotion()) draw(Math.PI / 4); // 回さず、形だけ
      else if (!spinning) {
        spinning = true;
        startedAt = performance.now();
        draw(0);
        raf = window.requestAnimationFrame(frame);
      }
    },
    play: () => undefined,
    // 画面に波が走る
    chain: (ms) => flash(parts, icon(), 'a-run', ms),
    destroy: stop,
  };
};

const trophyAnim: Maker = (parts) => {
  const { btn, icon, fx } = parts;
  let pressed = false;
  let held = false;
  let timer = 0;
  let clearScreen: (() => void) | null = null;
  const release = (): void => {
    pressed = false;
    window.clearTimeout(timer);
    icon().classList.remove('a-spin');
  };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    release();
    pressed = true;
    held = false;
    timer = window.setTimeout(() => {
      if (btn.closest('.desk.chaining, .desk.measuring')) return; // 測られている間も回らない
      held = true;
      kick(icon(), 'a-spin');
    }, HOLD_MS);
  });
  btn.addEventListener('pointerup', release);
  // 離れた・取り消されたときは click が来ないので、長押しの印も消す(指で離したあとの pointerleave は pressed が false)
  const abort = (): void => {
    if (!pressed) return;
    held = false;
    release();
  };
  btn.addEventListener('pointercancel', abort);
  btn.addEventListener('pointerleave', abort);
  btn.addEventListener('contextmenu', (e) => e.preventDefault()); // 長押しのメニューを出さない
  const shine = (): void => {
    flash(parts, icon(), 'a-shine', SHINE_MS);
    if (!reducedMotion()) smallConfetti(fx);
  };
  return {
    sync: () => undefined,
    play: (event) => {
      if (event === 'trophy-shine') shine();
    },
    chain: () => {
      shine();
      if (!reducedMotion()) clearScreen = screenConfetti();
    },
    consumeHold: () => {
      const was = held;
      held = false;
      return was;
    },
    destroy: () => {
      release();
      clearScreen?.();
    },
  };
};

export const MORE_MAKERS: Record<string, Maker> = {
  'desk-tester': testerAnim,
  'desk-tube': tubeAnim,
  'desk-scope': scopeAnim,
  'desk-trophy': trophyAnim,
};
