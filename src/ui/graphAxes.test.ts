import { describe, expect, it } from 'vitest';
import { autoRange, axisUnit, extendToTicks, isMixedUnits, kindsOf, probeAxes, unitOf } from './graphAxes';
import type { AxisSide } from './graphAxes';
import { bandHalfWidth } from './graphAxis';
import { windowStartIndex } from '../judge/judge';
import { getStage } from '../stages';
import { getTarget } from '../stages/target';
import { getLessonStage } from '../learn/stages';
import type { StageDef } from '../stages/types';

/** renderGraph と同じ取り方で、目標と許容の帯からその軸の範囲を決める(出力なし)。 */
function rangeOn(stage: StageDef, side: AxisSide, hidden: readonly number[] = []) {
  const target = getTarget(stage);
  const axes = probeAxes(kindsOf(stage));
  const N = target.samples[0].length;
  const tol = stage.judge.type === 'waveform' ? stage.judge.tolerance : null;
  const bandFrom = stage.judge.type === 'waveform' ? windowStartIndex(N, stage.durationS, stage.judge.fromS) : 0;
  const halves = target.samples.map((t) => (tol === null ? 0 : bandHalfWidth(t.subarray(bandFrom), tol)));
  return autoRange({
    k: axisUnit(kindsOf(stage), side).scale,
    targets: target.samples.filter((_, p) => axes[p] === side && !hidden.includes(p)),
    halves: halves.filter((_, p) => axes[p] === side && !hidden.includes(p)),
    bandFrom,
    base: null,
    ripple: null,
    outputs: [],
  });
}

describe('probeAxes・axisUnit', () => {
  it('812: 電圧 OUT は左(V)、電流は右(mA)', () => {
    const st = getLessonStage(812);
    expect(isMixedUnits(kindsOf(st))).toBe(true);
    expect(probeAxes(kindsOf(st))).toEqual(['left', 'right']);
    expect(axisUnit(kindsOf(st), 'left').label).toBe('V');
    expect(axisUnit(kindsOf(st), 'right')).toEqual({ scale: 1000, label: 'mA' });
  });
  it('805・809: 最初が電流でも、電流は右・電圧は左', () => {
    expect(probeAxes(kindsOf(getLessonStage(805)))).toEqual(['right', 'left']);
    expect(probeAxes(kindsOf(getLessonStage(809)))).toEqual(['right', 'left', 'left']);
    expect(axisUnit(kindsOf(getLessonStage(805)), 'left')).toEqual({ scale: 1, label: 'V' });
    expect(axisUnit(kindsOf(getLessonStage(809)), 'left')).toEqual({ scale: 1, label: 'V' });
  });
  it('種類が 1 つの面は軸 1 つで、単位は今までどおり', () => {
    for (const id of [1, 3]) {
      const st = getStage(id);
      expect(isMixedUnits(kindsOf(st))).toBe(false);
      expect(probeAxes(kindsOf(st)).every((a) => a === 'left')).toBe(true);
      expect(axisUnit(kindsOf(st), 'left')).toEqual(unitOf(st));
    }
    expect(axisUnit(kindsOf(getStage(3)), 'left').label).toBe('mA');
    expect(axisUnit(kindsOf(getStage(1)), 'left').label).toBe('V');
  });
});

describe('autoRange', () => {
  it('812: 電流の軸の上端は 0.5〜1 mA、電圧の軸は 5 V 前後', () => {
    const st = getLessonStage(812);
    const r = rangeOn(st, 'right');
    expect(r.hi).toBeGreaterThanOrEqual(0.5);
    expect(r.hi).toBeLessThanOrEqual(1);
    expect(r.lo).toBeLessThanOrEqual(0);
    expect(r.ticks).toContain(0);
    const l = rangeOn(st, 'left');
    expect(l.hi).toBeGreaterThanOrEqual(4.5);
    expect(l.hi).toBeLessThanOrEqual(7);
  });
  it.each([805, 809])('%i: 電圧の軸は 5 V 前後、電流の軸は mA の値', (id) => {
    const st = getLessonStage(id);
    const l = rangeOn(st, 'left');
    expect(l.hi).toBeGreaterThanOrEqual(4.5);
    expect(l.hi).toBeLessThanOrEqual(7);
    const target = getTarget(st);
    const maxA = Math.max(...probeAxes(kindsOf(st)).flatMap((a, p) => (a === 'right' ? Array.from(target.samples[p]) : [])));
    const r = rangeOn(st, 'right');
    expect(r.hi).toBeGreaterThanOrEqual(maxA * 1000);
    expect(r.hi).toBeLessThanOrEqual(maxA * 1000 * 2);
    expect(r.ticks).toContain(0);
  });
  it('出力が大きく外れる側は軸を切り、表示の単位で札の値を返す', () => {
    const r = autoRange({ k: 1000, targets: [[0, 0.001]], halves: [0], bandFrom: 0, base: null, ripple: null, outputs: [[0, 0.1]] });
    expect(r.clip.over).toBeCloseTo(100);
    expect(r.hi).toBeLessThan(10);
  });
  it('extendToTicks は目盛りの端まで伸ばす', () => {
    expect(extendToTicks(0.1, 4.7, [0, 2, 4, 6])).toEqual({ lo: 0, hi: 6 });
    expect(extendToTicks(1, 2, [1])).toEqual({ lo: 1, hi: 2 });
  });
});

describe('単元の面の凡例で測定点を隠したときの範囲(T177)', () => {
  it('879 で 1 段目を隠すと、縦軸は OUT と入力だけから決まり、狭くなる', () => {
    const st = getLessonStage(879);
    const labels = st.probes.map((p) => p.label);
    const idx = labels.findIndex((l) => l.includes('1 段目'));
    expect(idx).toBeGreaterThanOrEqual(0);
    const all = rangeOn(st, 'left');
    const without = rangeOn(st, 'left', [idx]);
    expect(without.hi - without.lo).toBeLessThan(all.hi - all.lo);
  });

  it('812 で片方の軸の測定点を全部隠しても、範囲は有限で lo < hi', () => {
    const st = getLessonStage(812);
    const axes = probeAxes(kindsOf(st));
    const rightIdx = axes.flatMap((a, p) => (a === 'right' ? [p] : []));
    const r = rangeOn(st, 'right', rightIdx);
    expect(Number.isFinite(r.lo) && Number.isFinite(r.hi)).toBe(true);
    expect(r.hi).toBeGreaterThan(r.lo);
    const left = rangeOn(st, 'left', rightIdx);
    expect(left.hi).toBeGreaterThan(left.lo);
  });
});
