// 実験室のグラフの境界(右の列の幅・グラフの高さ)の範囲と保存(T212)。DOM に触れない純粋な関数だけ。

export const LAB_GRAPH_LAYOUT_KEY = 'circuit-puzzle.labGraphLayout';

/** 右の列の幅の最小(px)と、画面の幅に対する最大の割合。 */
export const SIDE_MIN = 320;
export const SIDE_MAX_RATIO = 0.7;
/** グラフの高さの最小(px)と、画面の高さから引く余り(盤と見出しに残す分)。 */
export const GRAPH_MIN = 220;
export const GRAPH_ROOM = 160;

/** null は既定の大きさ(CSS の既定)。 */
export interface LabGraphLayout {
  sideWidth: number | null;
  graphHeight: number | null;
}

export const DEFAULT_LAB_GRAPH_LAYOUT: LabGraphLayout = { sideWidth: null, graphHeight: null };

/** 右の列の幅を範囲(320 px 〜 画面の幅の 70%)に収める。 */
export function clampSideWidth(w: number, viewportW: number): number {
  const max = Math.max(SIDE_MIN, Math.floor(viewportW * SIDE_MAX_RATIO));
  return Math.round(Math.min(Math.max(w, SIDE_MIN), max));
}

/** グラフの高さを範囲(220 px 〜 画面の高さ − 160 px)に収める。 */
export function clampGraphHeight(h: number, viewportH: number): number {
  const max = Math.max(GRAPH_MIN, viewportH - GRAPH_ROOM);
  return Math.round(Math.min(Math.max(h, GRAPH_MIN), max));
}

/** 画面の大きさに合わせて範囲に収め直す(null はそのまま)。 */
export function fitLabGraphLayout(l: LabGraphLayout, viewportW: number, viewportH: number): LabGraphLayout {
  return {
    sideWidth: l.sideWidth === null ? null : clampSideWidth(l.sideWidth, viewportW),
    graphHeight: l.graphHeight === null ? null : clampGraphHeight(l.graphHeight, viewportH),
  };
}

/** 保存した文字列を読む。読めない・数でない・範囲外の項目は既定(null)にする。 */
export function parseLabGraphLayout(raw: string | null, viewportW: number, viewportH: number): LabGraphLayout {
  if (raw === null) return DEFAULT_LAB_GRAPH_LAYOUT;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return DEFAULT_LAB_GRAPH_LAYOUT;
  }
  if (typeof v !== 'object' || v === null) return DEFAULT_LAB_GRAPH_LAYOUT;
  const o = v as Record<string, unknown>;
  const num = (x: unknown, lo: number, hi: number): number | null =>
    typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null;
  return {
    sideWidth: num(o.sideWidth, SIDE_MIN, Math.max(SIDE_MIN, viewportW * SIDE_MAX_RATIO)),
    graphHeight: num(o.graphHeight, GRAPH_MIN, Math.max(GRAPH_MIN, viewportH - GRAPH_ROOM)),
  };
}

export function serializeLabGraphLayout(l: LabGraphLayout): string {
  return JSON.stringify(l);
}
