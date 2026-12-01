// 実験室のグラフの表示の状態(T125〜T127)。純粋。実験室を開いている間だけ覚える(セーブしない)。

export interface LabGraphView {
  /** 測定点の並び(probeLabels)ごと。足りなければ false とみなす。T125 */
  hidden: readonly boolean[];
  /** T126。null = 全体 */
  time: { center: number; div: number } | null;
  /** T126。null = 自動 */
  volt: { div: number } | null;
  /** T127。0〜2 本 [V] */
  cursors: readonly number[];
}

export const DEFAULT_LAB_VIEW: LabGraphView = { hidden: [], time: null, volt: null, cursors: [] };

/** 測定点 p を隠していれば true。 */
export const isHidden = (view: LabGraphView | undefined, p: number): boolean => view?.hidden[p] === true;

/** 測定点 p の表示・非表示を入れ替えた新しい状態。 */
export function toggleHidden(view: LabGraphView, p: number): LabGraphView {
  const hidden = Array.from({ length: Math.max(view.hidden.length, p + 1) }, (_, i) => view.hidden[i] === true);
  hidden[p] = !hidden[p];
  return { ...view, hidden };
}

/** 隠した測定点の項目を除く(縦軸の範囲に入れないため)。 */
export function visibleItems<T>(items: readonly T[], view: LabGraphView | undefined): T[] {
  return items.filter((_, p) => !isHidden(view, p));
}
