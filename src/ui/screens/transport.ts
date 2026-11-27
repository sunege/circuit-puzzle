import { h } from '../dom';
import { speedLabel, stepSize } from '../playback';
import type { PlayPhase } from '../playback';

// 再生の操作の行(T83)。⏯・シークバー・速さ・テスター・✕(編集に戻る)。
// 盤の道具の行の代わりに盤の右下に出す(高さは道具の行と同じ 44 px)。

export interface TransportOptions {
  durationS: number;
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
  if (opts.reduced) toggle.hidden = true;
  const el = h('div', { class: 'board-tools transport', role: 'group', 'aria-label': '出力の再生' }, toggle, seek, speed, close);

  toggle.addEventListener('click', () => opts.onToggle());
  seek.addEventListener('input', () => opts.onSeek(Number(seek.value)));
  speed.addEventListener('click', () => opts.onSpeed());
  close.addEventListener('click', () => opts.onClose());

  return {
    el,
    sync(t, phase) {
      seek.value = String(t);
      seek.setAttribute('aria-valuetext', `${t.toFixed(durationS < 1 ? 3 : 2)} 秒`);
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
