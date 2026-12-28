// 「タイミング」のポップアップの純粋な計算(T70)。DOM には触れない。
import { MAX_FLIPS, TIMING_STEP_S } from '../../board/model';
import type { SwitchTiming } from '../../board/model';
import type { SpdtEvent, SwitchEvent } from '../../sim/types';

/** 浮動小数点の誤差を消して 0.1 の倍数にする。 */
export const roundStep = (t: number): number => Number((Math.round(t / TIMING_STEP_S) * TIMING_STEP_S).toFixed(1));

/** 観測時間の中で置ける最大の時刻(durationS 未満の 0.1 の倍数)。 */
function lastSlot(durationS: number): number {
  let t = roundStep(durationS);
  if (t >= durationS - 1e-9) t = roundStep(t - TIMING_STEP_S);
  return t;
}

/** 状態が同じ区間(帯の 1 区画)。state は timing.start と同じ 0 / 1。 */
export interface Segment {
  from: number;
  to: number;
  state: 0 | 1;
}

/** 帯の区間: 0 〜 durationS を、start から flips ごとに反転して区切る。観測時間の外の切り替えは無視する。 */
export function segmentsOf(timing: SwitchTiming, durationS: number): Segment[] {
  const out: Segment[] = [];
  let from = 0;
  let state = timing.start;
  for (const f of timing.flips) {
    if (f >= durationS) break;
    out.push({ from, to: f, state });
    from = f;
    state = state === 0 ? 1 : 0;
  }
  out.push({ from, to: durationS, state });
  return out;
}

/** i 番目の切り替えを置ける範囲 [最小, 最大]。前後の時刻と重ならず、0 より後・観測時間より前。 */
function flipRange(timing: SwitchTiming, i: number, durationS: number): [number, number] {
  const lo = i === 0 ? TIMING_STEP_S : roundStep(timing.flips[i - 1] + TIMING_STEP_S);
  const hi = i === timing.flips.length - 1 ? lastSlot(durationS) : roundStep(timing.flips[i + 1] - TIMING_STEP_S);
  return [lo, hi];
}

/** i 番目の切り替えを dir(±1)× 0.1 秒動かせる範囲か。前後の時刻と重ならず、0 より後・観測時間より前。 */
export function canStepFlip(timing: SwitchTiming, i: number, dir: -1 | 1, durationS: number): boolean {
  const cur = timing.flips[i];
  if (cur === undefined) return false;
  const next = roundStep(cur + dir * TIMING_STEP_S);
  const [lo, hi] = flipRange(timing, i, durationS);
  return next >= lo - 1e-9 && next <= hi + 1e-9;
}

/** i 番目の切り替えを 0.1 秒動かす。動かせなければ元のまま。 */
export function stepFlip(timing: SwitchTiming, i: number, dir: -1 | 1, durationS: number): SwitchTiming {
  if (!canStepFlip(timing, i, dir, durationS)) return timing;
  const flips = [...timing.flips];
  flips[i] = roundStep(flips[i] + dir * TIMING_STEP_S);
  return { start: timing.start, flips };
}

/** i 番目の切り替えを時刻 t の近くの 0.1 秒刻みへ動かす(帯のドラッグ)。前後の時刻・0・観測時間の手前で止まる。動かなければ元のまま。 */
export function moveFlip(timing: SwitchTiming, i: number, t: number, durationS: number): SwitchTiming {
  const cur = timing.flips[i];
  if (cur === undefined) return timing;
  const [lo, hi] = flipRange(timing, i, durationS);
  if (lo > hi) return timing;
  const next = Math.min(hi, Math.max(lo, roundStep(t)));
  if (next === cur) return timing;
  const flips = [...timing.flips];
  flips[i] = next;
  return { start: timing.start, flips };
}

/** 切り替えを 1 つ足した timing。最後の時刻 + 0.5 秒(観測時間を越えるなら越えない最大の位置)。置けなければ null。 */
export function addFlip(timing: SwitchTiming, durationS: number): SwitchTiming | null {
  if (timing.flips.length >= MAX_FLIPS) return null;
  const last = timing.flips.length > 0 ? timing.flips[timing.flips.length - 1] : 0;
  const t = Math.min(roundStep(last + 0.5), lastSlot(durationS));
  if (!(t > last + 1e-9)) return null;
  return { start: timing.start, flips: [...timing.flips, t] };
}

/** 帯の時刻 t にいちばん近い切り替えの番号。なければ -1。 */
export function nearestFlip(timing: SwitchTiming, t: number): number {
  let best = -1;
  timing.flips.forEach((f, i) => {
    if (best < 0 || Math.abs(f - t) < Math.abs(timing.flips[best] - t)) best = i;
  });
  return best;
}

export function removeFlip(timing: SwitchTiming, i: number): SwitchTiming {
  return { start: timing.start, flips: timing.flips.filter((_, k) => k !== i) };
}

export function setStart(timing: SwitchTiming, start: 0 | 1): SwitchTiming {
  return timing.start === start ? timing : { start, flips: [...timing.flips] };
}

export const sameTimingValue = (a: SwitchTiming, b: SwitchTiming): boolean =>
  a.start === b.start && a.flips.length === b.flips.length && a.flips.every((t, i) => t === b.flips[i]);

/** 面の switchEvents(時刻が決まっている面)を、帯に描ける timing にする。t ≤ 0 の最後の状態が最初、あとは状態が変わるたびに切り替え。 */
export function timingOfEvents(type: 'switch' | 'spdt', events: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] }): SwitchTiming {
  const states: { t: number; s: 0 | 1 }[] =
    type === 'switch'
      ? (events.switch ?? []).map((e) => ({ t: e.t, s: e.closed ? 1 : 0 }))
      : (events.spdt ?? []).map((e) => ({ t: e.t, s: e.to === 'b' ? 1 : 0 }));
  states.sort((a, b) => a.t - b.t);
  let state: 0 | 1 = 0;
  const flips: number[] = [];
  for (const e of states) {
    if (e.s === state) continue;
    if (e.t > 0) flips.push(e.t);
    state = e.s;
  }
  const start = states.filter((e) => e.t <= 0).reduce<0 | 1>((_, e) => e.s, 0);
  return { start, flips };
}
