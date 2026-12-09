// 部品が焼ける(T102): 判定の数値と、既存の面の想定解が焼けないこと。
import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import type { ElementSpec } from '../sim/types';
import { BURN_LIMITS, burnText, burnedParts, firstOver, maxMovingAverage, partHeat, partIdOf } from './burn';
import { setPartValue, withFixedParts } from '../board/model';
import { measureHints, measureOutcome } from '../ui/measure';
import { evaluateBoard } from './evaluate';
import { allStages, getStage } from './index';
import { legacyLimitStage } from './kitFixture';

function burns(elements: ElementSpec[], nodeCount: number, duration = 0.5, dt = 1e-3) {
  const netlist = { nodeCount, elements };
  const sim = simulate(netlist, { duration, dt });
  return { sim, list: burnedParts(netlist, sim, dt, partIdOf) };
}
const bat9: ElementSpec = { kind: 'battery', id: 'b', pos: 1, neg: 0, volts: 9 };

describe('burnedParts', () => {
  it('9 V → LED → GND(抵抗なし)は LED が焼ける(約 700 mA)', () => {
    const { list } = burns([bat9, { kind: 'led', id: 'l', anode: 1, cathode: 0 }], 2);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ partId: 'l', kind: 'led' });
    expect(list[0].value).toBeGreaterThan(0.6);
    expect(list[0].value).toBeLessThan(0.8);
    expect(burnText(list[0])).toContain('LED が焼けました');
  });

  it('9 V → 100 Ω → LED は焼ける(約 64 mA)。680 Ω なら焼けない', () => {
    const led: ElementSpec = { kind: 'led', id: 'l', anode: 2, cathode: 0 };
    const a = burns([bat9, { kind: 'resistor', id: 'r', a: 1, b: 2, ohms: 100 }, led], 3).list;
    expect(a.map((b) => b.partId)).toEqual(['l']);
    expect(a[0].value).toBeCloseTo(0.0643, 2);
    expect(burns([bat9, { kind: 'resistor', id: 'r', a: 1, b: 2, ohms: 680 }, led], 3).list).toEqual([]);
  });

  it('9 V → 47 Ω → GND は抵抗が焼ける(約 1.7 W)。100 Ω なら焼けない(0.81 W)', () => {
    const a = burns([bat9, { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 47 }], 2).list;
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ partId: 'r', kind: 'resistor', limit: BURN_LIMITS.resistorW });
    expect(a[0].value).toBeGreaterThan(1.6);
    expect(a[0].value).toBeLessThan(1.8);
    expect(burns([bat9, { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 100 }], 2).list).toEqual([]);
  });

  it('可変抵抗の半分(id に :aw)は部品 id にまとめる', () => {
    const { list } = burns([bat9, { kind: 'resistor', id: 'p:aw', a: 1, b: 0, ohms: 47 }], 2);
    expect(list.map((b) => b.partId)).toEqual(['p']);
  });

  it('方形波をトランジスタのベースに直接つなぐと焼ける(ベース約 830 mA)', () => {
    const { list } = burns(
      [
        { kind: 'acSource', id: 's', pos: 1, neg: 0, wave: 'square', amplitude: 4.5, offset: 4.5, hz: 5 },
        { kind: 'battery', id: 'v', pos: 2, neg: 0, volts: 9 },
        { kind: 'resistor', id: 'rc', a: 2, b: 3, ohms: 1000 },
        { kind: 'npn', id: 'q', base: 1, collector: 3, emitter: 0 },
      ],
      4,
    );
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ partId: 'q', kind: 'transistor', what: 'base' });
    expect(list[0].value).toBeGreaterThan(0.7);
  });
});

function heatOf(elements: ElementSpec[], nodeCount: number, dt = 1e-3) {
  const netlist = { nodeCount, elements };
  const sim = simulate(netlist, { duration: 2, dt });
  return partHeat(netlist, sim, dt, partIdOf);
}

describe('firstOver', () => {
  it('窓の移動平均が初めて閾値を超える添字。超えなければ −1', () => {
    expect(firstOver([0, 0, 1, 1, 1], 2, 0.4)).toBe(2);
    expect(firstOver([0.1, 0.1], 10, 0.5)).toBe(-1);
    expect(firstOver([], 3, 0)).toBe(-1);
  });
});

describe('partHeat(焼けた時刻と熱い部品)', () => {
  const sw: ElementSpec = { kind: 'switch', id: 's', a: 1, b: 2, events: [{ t: 1, closed: true }] };
  const ledAt2: ElementSpec = { kind: 'led', id: 'd', anode: 2, cathode: 0 };

  it('スイッチを閉じると焼ける LED は、その時刻に焼ける', () => {
    const h = heatOf([bat9, sw, ledAt2], 3);
    expect(h.burned).toHaveLength(1);
    expect(h.burned[0].partId).toBe('d');
    expect(h.burned[0].value).toBeCloseTo(0.6930, 3);
    expect(h.burned[0].atS).toBeCloseTo(1.007, 6);
    expect(h.hot).toEqual([]);
  });

  it('dt を 2e-4 にすると焼けた時刻は約 1.0072', () => {
    const h = heatOf([bat9, sw, ledAt2], 3, 2e-4);
    expect(h.burned[0].atS).toBeCloseTo(1.0072, 3);
  });

  it('抵抗なしの LED は、すぐ焼ける(0.007 秒)', () => {
    const h = heatOf([bat9, { kind: 'led', id: 'd', anode: 1, cathode: 0 }], 2);
    expect(h.burned[0].atS).toBeCloseTo(0.007, 3);
  });

  it('熱い LED(150 Ω)は焼けず、熱いと出る', () => {
    const elements: ElementSpec[] = [bat9, { kind: 'resistor', id: 'r', a: 1, b: 2, ohms: 150 }, ledAt2];
    const h = heatOf(elements, 3);
    expect(h.burned).toEqual([]);
    expect(h.hot).toHaveLength(1);
    expect(h.hot[0].partId).toBe('d');
    expect(h.hot[0].value).toBeCloseTo(0.04372, 3);
    expect(h.hot[0].atS).toBeCloseTo(0.08, 3);
    const swMid: ElementSpec = { kind: 'switch', id: 's', a: 1, b: 3, events: [{ t: 1, closed: true }] };
    const late = heatOf([bat9, swMid, { kind: 'resistor', id: 'r', a: 3, b: 2, ohms: 150 }, ledAt2], 4);
    expect(late.hot[0].atS).toBeCloseTo(1.08, 3);
  });

  it('220 Ω の LED は熱くもない(割合 0.608)', () => {
    const h = heatOf([bat9, { kind: 'resistor', id: 'r', a: 1, b: 2, ohms: 220 }, ledAt2], 3);
    expect(h.burned).toEqual([]);
    expect(h.hot).toEqual([]);
  });

  it('抵抗の電力: 82 Ω は熱いだけ、68 Ω は焼ける', () => {
    const hot = heatOf([bat9, { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 82 }], 2);
    expect(hot.burned).toEqual([]);
    expect(hot.hot).toHaveLength(1);
    expect(hot.hot[0].value).toBeCloseTo(0.9854, 3);
    expect(hot.hot[0].atS).toBeCloseTo(0.071, 3);
    const burn = heatOf([bat9, { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 68 }], 2);
    expect(burn.hot).toEqual([]);
    expect(burn.burned).toHaveLength(1);
    expect(burn.burned[0].value).toBeCloseTo(1.1877, 3);
    expect(burn.burned[0].atS).toBeCloseTo(0.084, 3);
  });
});

describe('maxMovingAverage', () => {
  it('窓より短い列は全体の平均、長い列は窓の移動平均の最大', () => {
    expect(maxMovingAverage([1, 3], 10)).toBe(2);
    expect(maxMovingAverage([0, 0, 4, 4, 0], 2)).toBe(4);
    expect(maxMovingAverage([0, 4, 0, 4, 0], 2)).toBe(2);
  });
});

describe('既存の面の想定解', () => {
  it('どの面も焼けない', () => {
    for (const stage of allStages()) {
      const ev = evaluateBoard(stage, stage.reference);
      expect(ev.burned, `面 ${stage.id}`).toEqual([]);
    }
  }, 30000);
});

describe('burnText', () => {
  it('抵抗は W、トランジスタはベースかコレクタを示す', () => {
    expect(burnText({ partId: 'r', kind: 'resistor', what: 'power', value: 1.72, limit: 1, atS: 0 })).toBe('抵抗が焼けました(約 1.7 W の熱が出ています。1 W までにしてください)');
    expect(burnText({ partId: 'q', kind: 'transistor', what: 'base', value: 0.83, limit: 0.05, atS: 0 })).toContain('ベースに約 830 mA');
  });
});

describe('面 21 で LED に 100 Ω', () => {
  it('合格にならず、手がかりの先頭が焼けの文', () => {
    const stage = legacyLimitStage(getStage(21)); // 100 Ω は部品セットの値にないので、上限だけの面で確かめる
    const board = setPartValue(withFixedParts(stage.fixedParts, stage.reference), 'p1', 100);
    const evaluation = evaluateBoard(stage, board);
    expect(evaluation.issues).toEqual([]);
    expect(evaluation.burned.map((b) => b.partId)).toEqual(['p2']);
    expect(measureOutcome(evaluation)).toBe('fail');
    const hints = measureHints(stage, { board, evaluation }, 'fresh');
    expect(hints?.lines[0]).toContain('LED が焼けました');
  });
});
