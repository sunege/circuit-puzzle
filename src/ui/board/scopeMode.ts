// オシロ(T257)のピンを立てる状態と、盤のピンの絵(チャンネルの色の輪と「1」「2」の札)。値はグラフに出すので吹き出しはない。
import type { GridPoint } from '../../board/model';
import { clearScopePins, NO_SCOPE_PINS, scopePinCount, SCOPE_CHANNELS, tapScopePin } from '../scopeModel';
import type { ScopePins } from '../scopeModel';
import { pointKey } from '../tester';
import type { InteractionCtx } from './context';
import { CELL } from './geometry';
import { s } from './svg';

export interface ScopeMode {
  /** ピンを立てる状態か(オシロのボタンがオン)。 */
  isOn(): boolean;
  /** 入り切り。切ってもピンは残す。 */
  setOn(on: boolean): void;
  pins(): ScopePins;
  count(): number;
  /** ピンを全部外す。 */
  clear(): void;
  /** 押した点のピンを立てる・移す・外す(tapScopePin)。 */
  toggle(p: GridPoint): void;
  /** ピンを svg に重ねる(入り切りによらず)。 */
  draw(): void;
}

/** ピンは面を開いている間だけ持つ(セーブしない)。ピンが変わるたびに onScopeChange で知らせる。 */
export function createScopeMode(ctx: InteractionCtx): ScopeMode {
  const { svg } = ctx.opts;
  let on = false;
  let pins: ScopePins = NO_SCOPE_PINS;
  const update = (next: ScopePins): void => {
    if (next === pins) return;
    pins = next;
    ctx.opts.onScopeChange?.();
  };
  return {
    isOn: () => on,
    setOn: (v) => void (on = v),
    pins: () => pins,
    count: () => scopePinCount(pins),
    clear: () => update(clearScopePins(pins)),
    toggle: (p) => update(tapScopePin(pins, p)),
    draw() {
      for (const c of SCOPE_CHANNELS) {
        const p = pins.ch[c];
        if (!p) continue;
        const x = p.x * CELL;
        const y = p.y * CELL;
        svg.append(
          s(
            'g',
            { class: `scope-pin ch-${c + 1}`, 'data-pin': pointKey(p) },
            s('circle', { cx: x, cy: y, r: 9, class: 'scope-ring' }),
            s('circle', { cx: x, cy: y, r: 3, class: 'scope-dot' }),
            s('text', { x: x + 11, y: y - 9, class: 'scope-tag' }, String(c + 1)),
          ),
        );
      }
    },
  };
}
