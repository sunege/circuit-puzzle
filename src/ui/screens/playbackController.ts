import type { GraphGeometry } from '../graph';
import { createGraphCursor } from '../graphCursor';
import { DEFAULT_PLAY_SPEED, nextSpeed, seekClamp, stepSize, xToTime } from '../playback';
import type { PlayPhase, PlaybackView, PlaySpeed } from '../playback';
import type { PlaybackKey } from '../playbackKeys';
import { createPlaybackClock } from '../playbackClock';
import { createScope } from '../scope';
import type { Scope } from '../scope';
import { createTransport } from './transport';

// 「出力」の再生(T83)。段階(first / playing / paused / ended)と時刻を持ち、
// 1 回目の掃引・グラフの時刻の線・再生の操作の行を受け持つ。測定と合否は measureController。

export interface PlaybackControllerOptions {
  durationS: number;
  /** 実験室(時刻を ms で書く。T92)。 */
  lab?: boolean;
  graphSvg: SVGSVGElement;
  /** 盤の右下の隅(.board-corner)。再生の行をここに足す。 */
  corner?: HTMLElement | null;
  /** 盤の道具の行(再生の行を出している間は隠す)。 */
  tools?: HTMLElement | null;
  /** テスターのボタン(と「ピンを外す」の入れ物。再生の行を出している間はそちらへ移す)。 */
  tester?: HTMLElement | null;
  /** 元に戻す・やり直す・全消去の入れ物(道具の行の中。再生の行を出している間は下端の行へ移して押せるままにする)。 */
  history?: HTMLElement | null;
  reduced: boolean;
  /** 時刻か段階が変わった(1 回目の掃引の間も)。 */
  onTime(view: PlaybackView): void;
  /** 1 回目の再生が最後に着いた(または飛ばした)。このとき段階はもう ended。 */
  onFirstEnd(): void;
  /** ✕(編集に戻る)で再生の行を閉じた。 */
  onClose(): void;
}

export interface PlaybackController {
  /** 測定した直後に呼ぶ。geometry(予約した軸のグラフ)があれば first で 0 から再生、null なら ended(最後の時刻)から。 */
  begin(geometry: GraphGeometry | null): void;
  /** first なら最後へ飛ばす(onFirstEnd が呼ばれる)。 */
  skipFirst(): void;
  inFirst(): boolean;
  /** グラフの画面の x(svg の座標)に対応する時刻(グラフを描く前なら null。T84)。 */
  timeAtX(x: number): number | null;
  /** その時刻へ移って paused にする(first や再生の行がないときは何もしない)。 */
  seekTo(t: number): void;
  /** キー操作(T84)。再生の行がない・first のときは何もしない。 */
  key(k: PlaybackKey): void;
  /** 再生の行を出している間の段階と時刻(出していなければ null)。 */
  view(): PlaybackView | null;
  /** グラフを描き直した(時刻の線を付け直す)。 */
  redrawn(geometry: GraphGeometry): void;
  /** 測定が古くなった: 止めて再生の行を閉じる(onClose は呼ばない)。 */
  deactivate(): void;
  destroy(): void;
}

/** 時刻 t を、グラフに描いた横軸の範囲(win。なければそのまま)に収める。 */
function clampToWindow(t: number, g: GraphGeometry): number {
  return g.win ? Math.min(g.win.t1, Math.max(g.win.t0, t)) : t;
}

export function createPlaybackController(opts: PlaybackControllerOptions): PlaybackController {
  const d = opts.durationS;
  const lab = opts.lab === true; // ms 表記は実験室だけ(T92)
  let active = false;
  let phase: PlayPhase = 'ended';
  let speed: PlaySpeed = DEFAULT_PLAY_SPEED;
  let scope: Scope | null = null;
  let geometry: GraphGeometry | null = null;
  const cursor = createGraphCursor(opts.graphSvg);

  const notify = (): void => {
    if (!active) return;
    const t = clock.time();
    transport?.sync(t, phase);
    if (phase === 'first') scope?.draw(t / d);
    else if (geometry) cursor.show(geometry, t, d, lab);
    opts.onTime({ phase, t });
  };
  const endFirst = (): void => {
    clock.pause();
    scope?.clear();
    scope = null;
    phase = 'ended';
    clock.seek(d);
    opts.onFirstEnd();
  };
  const clock = createPlaybackClock({
    durationS: d,
    onTime: notify,
    onEnd: () => {
      if (phase === 'first') endFirst();
      else {
        phase = 'ended';
        notify();
      }
    },
  });

  const toggle = (): void => {
    if (!active || phase === 'first' || opts.reduced) return;
    if (phase === 'playing') {
      clock.pause();
      phase = 'paused';
      notify();
      return;
    }
    const fromStart = phase === 'ended';
    phase = 'playing';
    if (fromStart) clock.seek(0);
    else notify();
    clock.play();
  };
  const seek = (t: number): void => {
    if (!active || phase === 'first') return;
    clock.pause();
    phase = 'paused';
    clock.seek(t);
  };

  const closeRow = (): void => {
    if (!active || phase === 'first') return;
    deactivate();
    opts.onClose();
  };
  const { corner, tools, tester, history } = opts;
  const transport =
    corner && tools
      ? createTransport({
          durationS: d,
          lab,
          reduced: opts.reduced,
          onToggle: toggle,
          onSeek: seek,
          onSpeed: () => {
            speed = nextSpeed(speed);
            clock.setSpeed(speed);
            transport?.setSpeed(speed);
          },
          onClose: closeRow,
        })
      : null;
  const testerNext = tester?.nextSibling ?? null; // 道具の行で戻す位置
  const historyHome = history?.parentElement ?? null;
  const historyNext = history?.nextSibling ?? null;
  if (transport && corner) {
    transport.el.hidden = true;
    corner.append(transport.el);
  }
  const showRow = (on: boolean): void => {
    if (!transport || !tools || !corner) return;
    transport.el.hidden = !on;
    tools.hidden = on;
    corner.classList.toggle('playback', on);
    if (history && historyHome) {
      if (on) tools.parentElement?.prepend(history);
      else historyHome.insertBefore(history, historyNext);
    }
    if (!tester) return;
    if (on) transport.adoptTester(tester);
    else if (testerNext && testerNext.parentNode === tools) tools.insertBefore(tester, testerNext);
    else tools.append(tester);
  };

  const deactivate = (): void => {
    if (!active) return;
    clock.pause();
    scope?.clear();
    scope = null;
    active = false;
    phase = 'ended';
    cursor.hide();
    showRow(false);
  };

  return {
    begin(geom) {
      clock.pause();
      scope?.clear();
      scope = null;
      cursor.hide();
      active = true;
      showRow(true);
      clock.setSpeed(speed);
      geometry = geom;
      if (geom) {
        phase = 'first';
        scope = createScope(opts.graphSvg, geom);
        clock.seek(0);
        clock.play();
      } else {
        phase = 'ended';
        clock.seek(d);
      }
    },
    skipFirst() {
      if (active && phase === 'first') endFirst();
    },
    inFirst: () => active && phase === 'first',
    // 実験室の拡大中(T126)は窓の中の時刻を選ぶ
    timeAtX: (x) => (geometry && ['wave', 'timing'].includes(geometry.kind ?? 'wave') ? clampToWindow(xToTime(x, geometry.xAt, d), geometry) : null),
    seekTo: seek,
    key(k) {
      if (!active || phase === 'first') return;
      if (k.kind === 'toggle') toggle();
      else if (k.kind === 'close') closeRow();
      else if (k.kind === 'edge') seek(k.to === 'start' ? 0 : d);
      else seek(seekClamp(clock.time() + k.dir * stepSize(d, k.big), d));
    },
    view: () => (active ? { phase, t: clock.time() } : null),
    redrawn(geom) {
      geometry = geom;
      if (active && phase !== 'first') cursor.show(geom, clock.time(), d, lab);
    },
    deactivate,
    destroy() {
      clock.destroy();
      scope?.clear();
      cursor.hide();
      transport?.el.remove();
    },
  };
}
