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

// ---- 拡大(T126)。時間は横 10 目盛り × s/div、電圧は縦 8 目盛り × V/div ----

/** 1-2-5 の並び(lo〜hi)。 */
function series125(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) {
    for (const m of [1, 2, 5]) {
      const v = Number((m * 10 ** e).toPrecision(3));
      if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(v);
    }
  }
  return out;
}

/** 時間の目盛りの大きさ [s/div](10 µs〜5 s)。 */
export const TIME_DIVS: readonly number[] = series125(1e-5, 5);
/** 電圧の目盛りの大きさ [V/div](1 mV〜5 V)。 */
export const VOLT_DIVS: readonly number[] = series125(1e-3, 5);
/** 横の目盛りの数。窓の幅 = TIME_GRID × div。 */
export const TIME_GRID = 10;
/** 縦の目盛りの数。範囲 = VOLT_GRID × div。 */
export const VOLT_GRID = 8;

/** 観測時間 durationS で選べる時間の div(窓の幅が観測時間より短いもの)。 */
export const selectableTimeDivs = (durationS: number): number[] => TIME_DIVS.filter((d) => TIME_GRID * d < durationS);

/** 中心を、幅 TIME_GRID × div の窓が 0〜durationS に収まる範囲に丸める。 */
function clampCenter(center: number, div: number, durationS: number): number {
  const half = (TIME_GRID * div) / 2;
  return Math.min(Math.max(center, half), Math.max(half, durationS - half));
}

/** 横軸の範囲。time が null なら全体。拡大中は center ± 5·div を 0〜durationS に収める(幅は変えない)。 */
export function timeWindow(view: LabGraphView, durationS: number): { t0: number; t1: number } {
  const time = view.time;
  if (time === null || TIME_GRID * time.div >= durationS) return { t0: 0, t1: durationS };
  const width = TIME_GRID * time.div;
  const t0 = Math.min(Math.max(0, time.center - width / 2), durationS - width);
  return { t0, t1: t0 + width };
}

/** 時間の拡大(+1)・縮小(−1)。中心は at。全体から +1 は選べる最大の div、最大の div から −1 は全体。 */
export function zoomTime(view: LabGraphView, dir: 1 | -1, durationS: number, at: number): LabGraphView {
  const divs = selectableTimeDivs(durationS);
  if (divs.length === 0) return view;
  const cur = view.time === null ? -1 : divs.findIndex((d) => Math.abs(d - (view.time?.div ?? 0)) < d * 1e-6);
  let next: number | null;
  if (dir === 1) {
    if (cur === 0) return view; // いちばん細かい
    next = cur === -1 ? divs[divs.length - 1] : divs[cur - 1];
  } else {
    if (cur === -1) return view; // 全体
    next = cur + 1 < divs.length ? divs[cur + 1] : null;
  }
  return { ...view, time: next === null ? null : { center: clampCenter(at, next, durationS), div: next } };
}

/** 窓を幅の半分だけ dir の向きにずらす(端で止まる)。全体のときは何もしない。 */
export function panTime(view: LabGraphView, dir: 1 | -1, durationS: number): LabGraphView {
  const time = view.time;
  if (time === null) return view;
  const start = clampCenter(time.center, time.div, durationS);
  const center = clampCenter(start + (dir * TIME_GRID * time.div) / 2, time.div, durationS);
  return center === time.center ? view : { ...view, time: { ...time, center } };
}

/** 再生の時刻 t が窓の外に出たら、t を中心に窓を移す(ページ送り)。 */
export function followTime(view: LabGraphView, t: number, durationS: number): LabGraphView {
  const time = view.time;
  if (time === null) return view;
  const { t0, t1 } = timeWindow(view, durationS);
  if (t >= t0 && t <= t1) return view;
  return { ...view, time: { ...time, center: clampCenter(t, time.div, durationS) } };
}

/**
 * 電圧の拡大(+1)・縮小(−1)。自動から +1 は、今の縦の範囲 autoSpan を 8 で割った値以上の最小の div。
 * 最大の div から −1 は自動。
 */
export function zoomVolt(view: LabGraphView, dir: 1 | -1, autoSpan: number): LabGraphView {
  const divs = VOLT_DIVS;
  const volt = view.volt;
  if (volt === null) {
    if (dir === -1) return view;
    const want = autoSpan / VOLT_GRID;
    const div = divs.find((d) => d >= want * (1 - 1e-9)) ?? divs[divs.length - 1];
    return { ...view, volt: { div } };
  }
  const cur = divs.findIndex((d) => Math.abs(d - volt.div) < d * 1e-6);
  if (dir === 1) return cur <= 0 ? view : { ...view, volt: { div: divs[cur - 1] } };
  return cur + 1 < divs.length && cur !== -1 ? { ...view, volt: { div: divs[cur + 1] } } : { ...view, volt: null };
}

/** 縦軸の範囲。volt が null なら auto。固定なら見えている値の (最小 + 最大)/2 を div の倍数に丸めて ±4·div。 */
export function voltRange(view: LabGraphView, values: readonly ArrayLike<number>[], auto: { lo: number; hi: number }): { lo: number; hi: number } {
  const volt = view.volt;
  if (volt === null) return auto;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of values) {
    for (let i = 0; i < s.length; i++) {
      const v = s[i];
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  const mid = lo <= hi ? (lo + hi) / 2 : 0;
  const center = Math.round(mid / volt.div) * volt.div;
  const half = (VOLT_GRID / 2) * volt.div;
  return { lo: center - half, hi: center + half };
}

const short3 = (x: number): string => String(Number(x.toPrecision(3)));

/** 目盛りの大きさの表記(「10 ms/div」「500 µs/div」「0.2 V/div」「50 mV/div」)。 */
export function formatDiv(div: number, unit: 's' | 'V'): string {
  if (unit === 's') {
    if (div >= 1) return `${short3(div)} s/div`;
    if (div >= 1e-3) return `${short3(div * 1e3)} ms/div`;
    return `${short3(div * 1e6)} µs/div`;
  }
  return div >= 0.1 ? `${short3(div)} V/div` : `${short3(div * 1e3)} mV/div`;
}
