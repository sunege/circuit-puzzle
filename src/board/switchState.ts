import type { NetlistContext } from './netlist';
import { partSwitchEvents } from './netlist';
import type { PlacedPart } from './model';
import type { SpdtEvent, SwitchEvent } from '../sim/types';

/** スイッチの記号に見せる状態(T71)。switch は closed、spdt は to。 */
export interface SwitchState {
  closed?: boolean;
  to?: 'a' | 'b';
}

/** 時刻の境目の許容(sim の約束どおり、t + 1e-9 以下のイベントを適用する)。 */
const EPS = 1e-9;

/**
 * スイッチ・切替スイッチの、時刻 t [s] の状態。イベントがなければ開・a。
 * switch でも spdt でもない部品は undefined。
 */
export function switchStateAt(
  part: Pick<PlacedPart, 'type' | 'timing'>,
  ctx: Pick<NetlistContext, 'switchEvents'>,
  t: number,
): SwitchState | undefined {
  if (part.type === 'switch') {
    let closed = false;
    for (const e of partSwitchEvents(part, ctx) as SwitchEvent[]) {
      if (e.t <= t + EPS) closed = e.closed;
    }
    return { closed };
  }
  if (part.type === 'spdt') {
    let to: 'a' | 'b' = 'a';
    for (const e of partSwitchEvents(part, ctx) as SpdtEvent[]) {
      if (e.t <= t + EPS) to = e.to;
    }
    return { to };
  }
  return undefined;
}
