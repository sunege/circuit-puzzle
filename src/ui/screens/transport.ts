import { h } from '../dom';
import { formatPlayTime, speedLabel, stepSize } from '../playback';
import type { PlayPhase } from '../playback';

// 再生の操作の行(T83)。⏯・シークバー・速さ・テスター・✕(編集に戻る)。
// 盤の道具の行の代わりに盤の右下に出す(高さは道具の行と同じ 44 px)。

export interface TransportOptions {
  durationS: number;
  lab?: boolean;
  /** prefers-reduced-motion: ⏯ を出さない(シークバーと速さは使える)。 */
  reduced: boolean;
  onToggle(): void;
  onSeek(t: number): void;
  onSpeed(): void;
  onClose(): void;
}

export interface Transport {
  el: HTMLElement;
  /** 時刻と段階に表示を合わせる。 */
  sync(t: number, phase: PlayPhase): void;
  setSpeed(speed: number): void;
  /** テスターのボタンをこの行に移す(行を閉じるときは呼ぶ側が戻す)。 */
  adoptTester(button: HTMLButtonElement): void;
}

/** 行の幅がこれ以上なら ⏮ と時刻の文字を出す [px]。 */
export const TRANSPORT_ROOMY_PX = 480;

export function createTransport(opts: TransportOptions): Transport {
  const { durationS } = opts;
  const toggle = h('button', { class: 'btn btn-icon transport-toggle', type: 'button', 'aria-label': '再生' }, '▶');
  const seek = h('input', {
    class: 'transport-seek',
    type: 'range',
    min: '0',
    max: String(durationS),
    step: String(stepSize(durationS)),
    value: String(durationS),
    'aria-label': '再生の時刻',
  });
  const speed = h('button', { class: 'btn transport-speed', type: 'button', 'aria-label': '再生の速さ' }, speedLabel(1));
  const close = h('button', { class: 'btn btn-icon transport-close', type: 'button', 'aria-label': '編集に戻る', title: '編集に戻る' }, '✕');
  // 広いときだけ出す ⏮(先頭へ)と時刻の文字(「2.31 / 5.00 s」。T84)
  const start = h('button', { class: 'btn btn-icon transport-start', type: 'button', 'aria-label': '先頭へ', title: '先頭へ (Home)', hidden: '' }, '⏮');
  const timeText = h('span', { class: 'transport-time', 'aria-hidden': 'true', hidden: '' });
  if (opts.reduced) toggle.hidden = true;
  const el = h('div', { class: 'board-tools transport', role: 'group', 'aria-label': '出力の再生' }, start, toggle, seek, timeText, speed, close);
  start.addEventListener('click', () => opts.onSeek(0));
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      const roomy = el.clientWidth >= TRANSPORT_ROOMY_PX;
      start.hidden = !roomy;
      timeText.hidden = !roomy;
    }).observe(el);
  }

  toggle.addEventListener('click', () => opts.onToggle());
  seek.addEventListener('input', () => opts.onSeek(Number(seek.value)));
  speed.addEventListener('click', () => opts.onSpeed());
  close.addEventListener('click', () => opts.onClose());

  return {
    el,
    sync(t, phase) {
      seek.value = String(t);
      timeText.textContent = `${formatPlayTime(t, durationS, opts.lab).replace(/ m?s$/, '')} / ${formatPlayTime(durationS, durationS, opts.lab)}`;
      seek.setAttribute('aria-valuetext', formatPlayTime(t, durationS, opts.lab));
      const playing = phase === 'playing' || phase === 'first';
      toggle.textContent = playing ? '❚❚' : '▶';
      toggle.setAttribute('aria-label', playing ? '一時停止' : '再生');
    },
    setSpeed(s) {
      speed.textContent = speedLabel(s);
    },
    adoptTester(button) {
      el.insertBefore(button, close);
    },
  };
}
