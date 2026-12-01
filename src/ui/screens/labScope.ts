// 実験室のグラフの表示の状態の持ち主(T125)。実験室を開いている間だけ。
import { DEFAULT_LAB_VIEW, toggleHidden } from '../labView';
import type { LabGraphView } from '../labView';

export interface LabScope {
  get(): LabGraphView;
  set(view: LabGraphView): void;
  /** 測定点 p の表示・非表示を入れ替える。 */
  toggle(p: number): void;
}

/** view が変わるたびに onChange(描き直し)を呼ぶ。 */
export function createLabScope(onChange: () => void): LabScope {
  let view = DEFAULT_LAB_VIEW;
  const set = (v: LabGraphView): void => {
    view = v;
    onChange();
  };
  return { get: () => view, set, toggle: (p) => set(toggleHidden(view, p)) };
}
