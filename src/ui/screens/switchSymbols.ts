import type { BoardState } from '../../board/model';
import { switchStateAt } from '../../board/switchState';
import type { NetlistContext } from '../../board/netlist';
import { updateSwitchSymbols } from '../board/render';
import type { SwitchAt } from '../board/render';

export interface SwitchClock {
  /** 部品ごとの、いまの時刻の状態(renderBoard に渡す)。 */
  at: SwitchAt;
  time(): number;
  /** 時刻だけ変える(描き直さない)。 */
  reset(t: number): void;
  /** 時刻を変えて、状態が変わったスイッチの記号だけ描き直す。 */
  set(t: number, svg: SVGSVGElement, drawn: BoardState | null): void;
}

/** スイッチ記号を描く時刻(T71)。ふだんは 0、演出中は掃引の時刻、測定した盤面のままなら観測時間の最後。 */
export function createSwitchClock(ctx: Pick<NetlistContext, 'switchEvents'>): SwitchClock {
  let time = 0;
  const at: SwitchAt = (p) => switchStateAt(p, ctx, time);
  return {
    at,
    time: () => time,
    reset: (t) => {
      time = t;
    },
    set(t, svg, drawn) {
      if (t === time) return;
      const before = time;
      time = t;
      if (!drawn) return;
      const changed = new Set<string>();
      for (const p of drawn.parts) {
        if (JSON.stringify(switchStateAt(p, ctx, before)) !== JSON.stringify(at(p))) changed.add(p.id);
      }
      if (changed.size > 0) updateSwitchSymbols(svg, drawn, at, changed);
    },
  };
}
