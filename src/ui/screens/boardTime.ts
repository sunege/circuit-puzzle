import type { BoardState } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import { netlistContextOf } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { LED_AROUND_FRACTION, ledGlows, renderLedGlows } from '../board/ledGlow';
import type { SwitchAt } from '../board/render';
import type { PlaybackView } from '../playback';
import { createSwitchClock } from './switchSymbols';

// 盤の上の、時刻で変わる表示(スイッチの記号・LED の光)をまとめて持つ(T83)。

export interface BoardTime {
  /** renderBoard に渡すスイッチの状態。 */
  at: SwitchAt;
  /** スイッチの時刻だけ変える(盤を描き直す前)。 */
  reset(t: number): void;
  /** スイッチの時刻を変えて、変わった記号だけ描き直す。 */
  setSwitchTime(t: number): void;
  /** 再生の時刻(null = 再生の行を出していない。LED は最後の 20% の平均に戻る)。 */
  setPlayback(view: PlaybackView | null): void;
  /** LED の光を描き直す(ev を渡せば、それを今の評価として覚える)。 */
  glow(ev?: Evaluation | null): void;
}

export function createBoardTime(stage: StageDef, svg: SVGSVGElement, getDrawn: () => BoardState | null): BoardTime {
  const clock = createSwitchClock(netlistContextOf(stage));
  let view: PlaybackView | null = null;
  let lastEv: Evaluation | null = null;
  const glow = (ev?: Evaluation | null): void => {
    if (ev !== undefined) lastEv = ev;
    const b = getDrawn();
    if (!b) return;
    const around = view ? { t: view.t, half: stage.durationS * LED_AROUND_FRACTION } : undefined;
    renderLedGlows(svg, ledGlows(b, lastEv, around));
  };
  return {
    at: clock.at,
    reset: (t) => clock.reset(t),
    setSwitchTime: (t) => clock.set(t, svg, getDrawn()),
    setPlayback(v) {
      view = v;
      glow();
    },
    glow,
  };
}
