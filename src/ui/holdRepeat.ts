// 押している間くり返す(表示の ▲▼ 用)。押した瞬間に 1 回、約 400 ms 後から約 90 ms ごとに 1 回。
const FIRST_DELAY_MS = 400;
const REPEAT_MS = 90;

export interface Repeater {
  start(): void;
  stop(): void;
}

/** タイマーだけの純粋な部分。`canRun` が false になったら止める。 */
export function createRepeater(step: () => void, canRun: () => boolean = () => true): Repeater {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const tick = (): void => {
    if (!canRun()) return stop();
    step();
    timer = setTimeout(tick, REPEAT_MS);
  };
  return {
    start() {
      stop();
      if (!canRun()) return;
      step();
      timer = setTimeout(tick, FIRST_DELAY_MS);
    },
    stop,
  };
}

/** ボタンに「押している間動く」を付ける。キーボードの click は 1 回 1 回のまま。 */
export function holdRepeat(button: HTMLButtonElement, step: () => void): void {
  const rep = createRepeater(step, () => !button.disabled);
  let pressed = false;
  button.style.touchAction = 'manipulation';
  button.style.userSelect = 'none';
  button.style.setProperty('-webkit-user-select', 'none');
  button.style.setProperty('-webkit-touch-callout', 'none');
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || button.disabled) return;
    pressed = true;
    rep.start();
  });
  const end = (): void => rep.stop();
  button.addEventListener('pointerup', end);
  button.addEventListener('pointerleave', end);
  button.addEventListener('pointercancel', end);
  button.addEventListener('click', (e) => {
    // 押し下げで動いたあとの click(マウス・タッチ)では動かさない。キーボードは detail が 0。
    if (pressed || e.detail > 0) {
      pressed = false;
      return;
    }
    step();
  });
}
