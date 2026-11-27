import { advance, DEFAULT_PLAY_SPEED, seekClamp } from './playback';

// 再生の時計(T83)。requestAnimationFrame で時刻を進め、最後に着いたら止めて onEnd を呼ぶ。

export interface PlaybackClockOptions {
  durationS: number;
  /** 時刻が変わった(play の進み・seek)。 */
  onTime(t: number): void;
  /** 再生が最後の時刻に着いて止まった(seek では呼ばない)。 */
  onEnd(): void;
}

export interface PlaybackClock {
  /** 今の時刻から再生する(最後にいるなら 0 から)。 */
  play(): void;
  pause(): void;
  toggle(): void;
  /** 時刻を移す(再生中なら続きをそこから)。onTime を呼ぶ。 */
  seek(t: number): void;
  setSpeed(speed: number): void;
  time(): number;
  playing(): boolean;
  destroy(): void;
}

/** 1 フレームで進める時間の上限 [ms](タブを戻したときに飛ばないように)。 */
const MAX_FRAME_MS = 100;

export function createPlaybackClock(opts: PlaybackClockOptions): PlaybackClock {
  const { durationS } = opts;
  let t = 0;
  let speed: number = DEFAULT_PLAY_SPEED;
  let raf = 0;
  let last = 0;

  const stop = (): void => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const tick = (now: number): void => {
    raf = 0;
    const dt = Math.min(MAX_FRAME_MS, Math.max(0, now - last));
    last = now;
    t = advance(t, dt, durationS, speed);
    opts.onTime(t);
    if (t >= durationS) {
      opts.onEnd();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  const play = (): void => {
    if (raf) return;
    if (t >= durationS) {
      t = 0;
      opts.onTime(t);
    }
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  return {
    play,
    pause: stop,
    toggle: () => (raf ? stop() : play()),
    seek(next) {
      t = seekClamp(next, durationS);
      last = performance.now();
      opts.onTime(t);
    },
    setSpeed(s) {
      speed = s;
    },
    time: () => t,
    playing: () => raf !== 0,
    destroy: stop,
  };
}
