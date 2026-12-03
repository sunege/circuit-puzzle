import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { LAB_STAGE } from '../stages/lab';
import { getLessonStage } from '../learn/stages';
import { getStage } from '../stages';
import { alignZeroAxes, axisUnit, isMixedUnits, kindsOf, probeAxes } from './graphAxes';
import { graphProbes } from './graphProbes';
import { DEFAULT_LAB_VIEW, isProbeHidden, toggleCurrent, toggleHidden } from './labView';

const wire = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

/** T183 の盤(電池 9 V → 抵抗 1 kΩ → 電流計 → OUT1 → GND)。two なら電流計をもう 1 つ(どこにもつながない)。 */
function series(two = false): BoardState {
  return {
    parts: [
      { id: 'p1', type: 'battery', x: 0, y: 8, rot: 90, value: 9 },
      { id: 'p2', type: 'resistor', x: 4, y: 3, rot: 0, value: 1000 },
      { id: 'p3', type: 'ammeter', x: 6, y: 3, rot: 0 },
      ...(two ? [{ id: 'p4', type: 'ammeter' as const, x: 2, y: 6, rot: 0 as const }] : []),
    ],
    wires: [wire('w1', [0, 10], [0, 12]), wire('w2', [0, 8], [0, 3]), wire('w3', [0, 3], [4, 3]), wire('w4', [8, 3], [12, 3]), wire('w5', [12, 3], [12, 12])],
    markerOff: ['OUT2', 'OUT3'],
  };
}

describe('軸を測定点の種類から決める(T184)', () => {
  it('電圧 2 つと電流 1 つなら電流が右の mA、電流だけなら左が mA', () => {
    expect(probeAxes(['voltage', 'voltage', 'current'])).toEqual(['left', 'left', 'right']);
    expect(axisUnit(['voltage', 'current'], 'left').label).toBe('V');
    expect(isMixedUnits(['current'])).toBe(false);
    expect(axisUnit(['current'], 'left').label).toBe('mA');
  });
  it('パズルの面・単元の面 812 は面の種類どおり', () => {
    expect(axisUnit(kindsOf(getStage(3)), 'left').label).toBe('mA');
    const st = getLessonStage(812);
    const pr = graphProbes({ stage: st, measured: null, live: null, view: DEFAULT_LAB_VIEW, toggles: true });
    expect(pr.mixed).toBe(isMixedUnits(kindsOf(st)));
    expect(st.probes.map((_, p) => pr.out.side(p))).toEqual(probeAxes(kindsOf(st)));
    // 単元の面の電流は番号ごと(最初は出す)
    expect(st.probes.some((_, p) => pr.out.hidden(p))).toBe(false);
  });
});

describe('実験室の電流の出し隠し(T184)', () => {
  it('最初から電流も電圧も出す。電流は右の軸', () => {
    const ev = evaluateBoard(LAB_STAGE, series());
    const pr = graphProbes({ stage: LAB_STAGE, measured: ev, live: ev, view: DEFAULT_LAB_VIEW, toggles: true });
    expect(pr.out.desc.map((d) => d.label)).toEqual(['OUT1', '電流1']);
    expect(pr.mixed).toBe(true);
    expect([pr.out.hidden(0), pr.out.hidden(1)]).toEqual([false, false]);
    expect([pr.out.side(0), pr.out.side(1)]).toEqual(['left', 'right']);
    expect(pr.out.current(0)).toBeUndefined();
    expect(pr.out.current(1)).toBe('電流1');
  });
  it('電流1 を隠してから電流2 を足しても、電流1 は隠れたまま、電流2 は出ている', () => {
    const view = toggleCurrent(DEFAULT_LAB_VIEW, '電流1');
    const ev = evaluateBoard(LAB_STAGE, series(true));
    const pr = graphProbes({ stage: LAB_STAGE, measured: ev, live: ev, view, toggles: true });
    expect(pr.out.desc.map((d) => d.label)).toEqual(['OUT1', '電流1', '電流2']);
    expect([0, 1, 2].map((p) => pr.out.hidden(p))).toEqual([false, true, false]);
  });
  it('電圧の測定点の出し隠しは今までどおり番号ごと。電流の出し隠しは 2 回で元に戻る', () => {
    const v = toggleHidden(DEFAULT_LAB_VIEW, 0);
    expect(isProbeHidden(v, 0)).toBe(true);
    expect(isProbeHidden(v, 1, '電流1')).toBe(false);
    const hidden = toggleCurrent(v, '電流1');
    expect(isProbeHidden(hidden, 1, '電流1')).toBe(true);
    expect(toggleCurrent(hidden, '電流1').hiddenCurrents).toEqual([]);
  });
});

describe('左右の軸の 0 をそろえる', () => {
  const r = (lo: number, hi: number) => ({ lo, hi, ticks: [], clip: { over: null, under: null } });
  const z = (a: { lo: number; hi: number }) => -a.lo / (a.hi - a.lo);
  it('左 0〜10 V・右 −2〜2 mA は 0 の高さがそろい、どちらも元の範囲を含む', () => {
    const { left, right } = alignZeroAxes(r(0, 10), r(-2, 2), false);
    expect(z(left)).toBeCloseTo(z(right), 9);
    expect(left.lo).toBeLessThanOrEqual(0);
    expect(left.hi).toBeGreaterThanOrEqual(10);
    expect(right.lo).toBeLessThanOrEqual(-2);
    expect(right.hi).toBeGreaterThanOrEqual(2);
    expect(left.ticks).toContain(0);
  });
  it('左を固定(電圧の拡大)していれば左は変えず、右を左の 0 に合わせる。左の 0 が枠の外なら合わせない', () => {
    const fixed = r(-4, 4);
    const a = alignZeroAxes(fixed, r(0, 9), true);
    expect(a.left).toBe(fixed);
    expect(z(a.right)).toBeCloseTo(0.5, 9);
    expect(a.right.hi).toBeGreaterThanOrEqual(9);
    const out = r(2, 6);
    const right = r(0, 9);
    expect(alignZeroAxes(out, right, true).right).toBe(right);
  });
  it('左右とも 0 が下端なら変えない', () => {
    const left = r(0, 5);
    const right = r(0, 0.5);
    const a = alignZeroAxes(left, right, false);
    expect(a.left).toBe(left);
    expect(a.right).toBe(right);
  });
});
