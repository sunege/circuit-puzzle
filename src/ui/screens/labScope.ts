// 実験室のグラフの表示の状態の持ち主(T125・T126)。実験室を開いている間だけ。
import { DEFAULT_LAB_VIEW, followTime, moveCursor, toggleCurrent, toggleHidden } from '../labView';
import type { GraphMode, LabGraphView } from '../labView';

export interface LabScope {
  get(): LabGraphView;
  set(view: LabGraphView): void;
  /** 測定点 p の表示・非表示を入れ替える。current(実験室の電流計の名前)があれば名前で覚える(T184)。 */
  toggle(p: number, current?: string): void;
  /** 再生の時刻 t が拡大の窓の外に出たら、窓を t へ移す(ページ送り。T126)。 */
  follow(t: number): void;
  /** i 本目の水平カーソルを電圧 v へ(T127)。 */
  moveCursor(i: number, v: number): void;
}

/** view が変わるたびに onChange(描き直し)を呼ぶ。durationS は観測時間(変えると画面ごと作り直すので固定)。initialMode は開いた回路例が決めるグラフの種類(T295)、initialSquare は XY の「縦横をそろえる」(T300)。 */
export function createLabScope(onChange: () => void, durationS: number, initialMode?: GraphMode, initialSquare = false): LabScope {
  let view = initialMode ? { ...DEFAULT_LAB_VIEW, mode: initialMode, xySquare: initialSquare } : DEFAULT_LAB_VIEW;
  const set = (v: LabGraphView): void => {
    if (v === view) return;
    view = v;
    onChange();
  };
  return {
    get: () => view,
    set,
    toggle: (p, current) => set(current !== undefined ? toggleCurrent(view, current) : toggleHidden(view, p)),
    follow: (t) => set(followTime(view, t, durationS)),
    moveCursor: (i, v) => set(moveCursor(view, i, v)),
  };
}
