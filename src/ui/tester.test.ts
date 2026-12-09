import { describe, expect, it } from 'vitest';
import { stageMarkers } from '../stages/types';
import { getStage } from '../stages';
import { legacyLimitStage } from '../stages/kitFixture';
import { evaluateBoard } from '../stages/evaluate';
import type { Evaluation } from '../stages/evaluate';
import { addPart, addWire, EMPTY_BOARD, setPartValue, withFixedParts } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { clearPins, formatAtTime, formatDifference, formatReading, formatVolts, isSteady, NO_PINS, pointKey, setPlacing, tapPin, testerReading, testerSeries, testerState, togglePin, voltageAt } from './tester';

const refEvaluation = (id: number): Evaluation => {
  const stage = getStage(id);
  return evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference));
};

describe('pointNodes', () => {
  const ctx = { markers: [{ label: 'GND', x: 0, y: 0 }, { label: 'OUT', x: 4, y: 0 }], probes: [] };

  it('端子・マーカー・配線の途中の格子点が、つながる節点に対応する', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 0, y: 2, rot: 0, value: 100 }); // a (0,2) b (2,2)
    b = addWire(b, { x: 0, y: 2 }, { x: 0, y: 0 }); // a → GND(途中 (0,1))
    b = addWire(b, { x: 2, y: 2 }, { x: 4, y: 2 }); // b から右へ(途中 (3,2))
    b = addWire(b, { x: 4, y: 2 }, { x: 4, y: 0 }); // OUT へ(途中 (4,1))
    const { pointNodes, markerNodes } = boardToNetlist(b, ctx);
    expect(pointNodes['0,0']).toBe(0);
    expect(pointNodes['0,1']).toBe(0);
    expect(pointNodes['0,2']).toBe(0);
    expect(pointNodes['2,2']).toBe(markerNodes.OUT);
    expect(pointNodes['3,2']).toBe(markerNodes.OUT);
    expect(pointNodes['4,1']).toBe(markerNodes.OUT);
    expect(pointNodes['4,0']).toBe(markerNodes.OUT);
    expect(pointNodes['1,1']).toBeUndefined(); // 何もない点
  });

  it('端子もマーカーもない孤立した配線の点は対象外(節点を増やさない)', () => {
    const b = addWire(EMPTY_BOARD, { x: 5, y: 5 }, { x: 7, y: 5 });
    const r = boardToNetlist(b, ctx);
    expect(r.pointNodes['6,5']).toBeUndefined();
    expect(r.netlist.nodeCount).toBe(2);
  });

  it('途中どうしで交わるだけの点は、どちらの節点でもないので対象外', () => {
    let b = addWire(EMPTY_BOARD, { x: 0, y: 2 }, { x: 4, y: 2 });
    b = addWire(b, { x: 2, y: 0 }, { x: 2, y: 4 });
    b = addPart(b, { type: 'resistor', x: 0, y: 2, rot: 270, value: 100 });
    b = addPart(b, { type: 'resistor', x: 2, y: 0, rot: 0, value: 100 });
    const { pointNodes } = boardToNetlist(b, ctx);
    expect(pointNodes['2,2']).toBeUndefined();
    expect(pointNodes['1,2']).toBeDefined();
    expect(pointNodes['2,1']).toBeDefined();
    expect(pointNodes['1,2']).not.toBe(pointNodes['2,1']);
  });
});

describe('testerReading', () => {
  it('面 2 の想定解: OUT は約 3.00 V、電池の + 側は 9 V 弱', () => {
    const stage = legacyLimitStage(getStage(2));
    const ev = refEvaluation(2);
    expect(ev.pointNodes).not.toBeNull();
    const out = stage.markers.find((m) => m.label === 'OUT');
    if (!out) throw new Error('OUT がない');
    const r = testerReading(ev, out);
    expect(r).not.toBeNull();
    expect(r?.final).toBeCloseTo(3, 1);
    const bat = withFixedParts(stage.fixedParts, stage.reference).parts.find((p) => p.type === 'battery');
    if (!bat) throw new Error('電池がない');
    const pos = testerReading(ev, { x: bat.x, y: bat.y });
    expect(pos?.final).toBeGreaterThan(8.9);
    expect(pos?.final).toBeLessThanOrEqual(9);
  });

  it('GND レールの点は 0 V', () => {
    const stage = legacyLimitStage(getStage(2));
    const gnd = stageMarkers(stage).find((m) => m.rail);
    if (!gnd) throw new Error('GND がない');
    expect(testerReading(refEvaluation(2), gnd)?.final).toBeCloseTo(0, 6);
  });

  it('面 6 の OUT は変化する(min < max)', () => {
    const stage = legacyLimitStage(getStage(6));
    const out = stage.markers.find((m) => m.label === 'OUT');
    if (!out) throw new Error('OUT がない');
    const r = testerReading(refEvaluation(6), out);
    expect(r).not.toBeNull();
    if (!r) return;
    expect(r.max).toBeGreaterThan(r.min + 1);
    expect(isSteady(r)).toBe(false);
    expect(formatReading(r)).toMatch(/^最後 \d+\.\d\d V\(\d+\.\d\d〜\d+\.\d\d V\)$/);
  });

  it('抵抗の値を変えると読み取り値が変わる', () => {
    const stage = legacyLimitStage(getStage(2));
    const board = withFixedParts(stage.fixedParts, stage.reference);
    const out = stage.markers.find((m) => m.label === 'OUT');
    const res = board.parts.find((p) => p.type === 'resistor' && !p.fixed);
    if (!out || !res) throw new Error('想定解が想定と違う');
    const before = testerReading(evaluateBoard(stage, board), out)?.final ?? NaN;
    const after = testerReading(evaluateBoard(stage, setPartValue(board, res.id, 100000)), out)?.final ?? NaN;
    expect(Math.abs(after - before)).toBeGreaterThan(0.1);
  });

  it('対応する節点がない点、検証エラーのある盤、評価なしは null', () => {
    const ev = refEvaluation(2);
    expect(testerReading(ev, { x: 99, y: 99 })).toBeNull();
    expect(testerReading(null, { x: 0, y: 0 })).toBeNull();
    const bad = evaluateBoard(legacyLimitStage(getStage(2)), addPart(EMPTY_BOARD, { type: 'resistor', x: -5, y: -5, value: 100 }));
    expect(bad.issues.length).toBeGreaterThan(0);
    expect(bad.pointNodes).toBeNull();
    expect(testerReading(bad, { x: 0, y: 0 })).toBeNull();
  });
});

describe('testerSeries', () => {
  const outOf = (id: number) => {
    const out = getStage(id).markers.find((m) => m.label === 'OUT');
    if (!out) throw new Error('OUT がない');
    return out;
  };

  it('面 7 の OUT: 60 点に間引き、最初と最後は元の列と同じ、範囲は testerReading の min〜max に収まる', () => {
    const ev = refEvaluation(7);
    const out = outOf(7);
    const series = testerSeries(ev, out);
    const r = testerReading(ev, out);
    if (!series || !r || !ev.sim || !ev.pointNodes) throw new Error('読めない');
    expect(series).toHaveLength(60);
    const full = ev.sim.voltages[ev.pointNodes[`${out.x},${out.y}`]];
    expect(series[0]).toBeCloseTo(full[0], 9);
    expect(series[59]).toBeCloseTo(r.final, 9);
    for (const v of series) {
      expect(v).toBeGreaterThanOrEqual(r.min - 1e-12);
      expect(v).toBeLessThanOrEqual(r.max + 1e-12);
    }
    expect(Math.max(...series) - Math.min(...series)).toBeGreaterThan(0.5 * (r.max - r.min));
  });

  it('n を指定でき、ステップ数より多い n はステップ数で打ち切る', () => {
    const ev = refEvaluation(7);
    const out = outOf(7);
    expect(testerSeries(ev, out, 10)).toHaveLength(10);
    const steps = ev.sim?.voltages[0].length ?? 0;
    expect(testerSeries(ev, out, steps + 100)).toHaveLength(steps);
  });

  it('testerReading と同じ条件で null', () => {
    expect(testerSeries(refEvaluation(2), { x: 99, y: 99 })).toBeNull();
    expect(testerSeries(null, { x: 0, y: 0 })).toBeNull();
    const bad = evaluateBoard(legacyLimitStage(getStage(2)), addPart(EMPTY_BOARD, { type: 'resistor', x: -5, y: -5, value: 100 }));
    expect(testerSeries(bad, { x: 0, y: 0 })).toBeNull();
  });
});

describe('書式', () => {
  it('変化が小さければ 1 つの値、大きければ「最後 … V(最小〜最大 V)」', () => {
    expect(formatReading({ final: 3, min: 3, max: 3 })).toBe('3.00 V');
    expect(formatReading({ final: 8.99, min: 8.98, max: 9 })).toBe('8.99 V'); // 0.02 V 以内
    expect(formatReading({ final: 99, min: 98.5, max: 100 })).toBe('99.00 V'); // 2% 以内
    expect(formatReading({ final: 3, min: 0, max: 4.32 })).toBe('最後 3.00 V(0.00〜4.32 V)');
    expect(formatReading(null)).toBe('—');
    expect(formatVolts(-0.001)).toBe('0.00 V');
  });

  it('2 点の差は最後の時刻の絶対値', () => {
    const a = { final: 4.5, min: 0, max: 4.5 };
    const b = { final: 3, min: 3, max: 3 };
    expect(formatDifference(a, b)).toBe('2 点の差 1.50 V');
    expect(formatDifference(b, a)).toBe('2 点の差 1.50 V');
    expect(formatDifference(a, null)).toBe('2 点の差 —');
  });
});

describe('togglePin', () => {
  it('最大 2 本。3 本目で古いほうが消え、同じ点をもう一度で外れる', () => {
    let pins = togglePin([], { x: 1, y: 1 });
    pins = togglePin(pins, { x: 2, y: 2 });
    expect(pins).toHaveLength(2);
    pins = togglePin(pins, { x: 3, y: 3 });
    expect(pins).toEqual([{ x: 2, y: 2 }, { x: 3, y: 3 }]);
    pins = togglePin(pins, { x: 2, y: 2 });
    expect(pins).toEqual([{ x: 3, y: 3 }]);
  });
});

describe('止めた時刻の読み(T86)', () => {
  it('voltageAt は時刻に最も近いステップの電圧、formatAtTime は電圧と時刻の文字', () => {
    const stage = legacyLimitStage(getStage(9));
    const ev = refEvaluation(9);
    const out = stageMarkers(stage).find((m) => m.label === 'OUT');
    expect(out).toBeDefined();
    if (!out || !ev.sim) return;
    const node = ev.pointNodes?.[pointKey(out)];
    expect(node).toBeDefined();
    if (node === undefined) return;
    const series = ev.sim.voltages[node];
    const n = Math.round(series.length / 2);
    const t = ev.sim.times[n];
    expect(voltageAt(ev, out, t)).toBeCloseTo(series[n], 9);
    expect(voltageAt(ev, { x: -5, y: -5 }, t)).toBeNull();
    expect(voltageAt(null, out, t)).toBeNull();
    expect(formatAtTime(2.314, 2.31)).toBe('2.31 V (2.31 s)');
    expect(formatAtTime(null, 1)).toBe('—');
  });
});

describe('テスターの状態(T123)', () => {
  const a = { x: 1, y: 1 };
  const b = { x: 2, y: 2 };
  it('testerState: オンなら placing、オフでピンがあれば pinned、なければ off', () => {
    expect(testerState(true, [])).toBe('placing');
    expect(testerState(true, [a])).toBe('placing');
    expect(testerState(false, [a, b])).toBe('pinned');
    expect(testerState(false, [])).toBe('off');
  });
  it('ピンを立ててオフにしてもピンが残り、「ピンを外す」で消える', () => {
    let s = setPlacing(NO_PINS, true);
    s = tapPin(tapPin(s, a), b);
    s = setPlacing(s, false);
    expect(s.pins).toEqual([a, b]);
    expect(testerState(s.on, s.pins)).toBe('pinned');
    // 刺したままの間のタップではピンは変わらない(編集はふだんどおり)
    expect(tapPin(s, a)).toBe(s);
    s = clearPins(s);
    expect(s.pins).toEqual([]);
    expect(testerState(s.on, s.pins)).toBe('off');
  });
  it('ピンを立てる状態で同じ点を押すと外れる', () => {
    const s = tapPin(tapPin(setPlacing(NO_PINS, true), a), a);
    expect(s.pins).toEqual([]);
  });
});
