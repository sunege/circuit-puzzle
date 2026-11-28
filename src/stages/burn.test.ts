// 部品が焼ける(T102): 判定の数値と、既存の面の想定解が焼けないこと。
import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import type { ElementSpec } from '../sim/types';
import { BURN_LIMITS, burnText, burnedParts, maxMovingAverage, partIdOf } from './burn';
import { setPartValue, withFixedParts } from '../board/model';
import { measureHints, measureOutcome } from '../ui/measure';
import { evaluateBoard } from './evaluate';
import { allStages, getStage } from './index';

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
  });
});

describe('burnText', () => {
  it('抵抗は W、トランジスタはベースかコレクタを示す', () => {
    expect(burnText({ partId: 'r', kind: 'resistor', what: 'power', value: 1.72, limit: 1 })).toBe('抵抗が焼けました(約 1.7 W の熱が出ています。1 W までにしてください)');
    expect(burnText({ partId: 'q', kind: 'transistor', what: 'base', value: 0.83, limit: 0.05 })).toContain('ベースに約 830 mA');
  });
});

describe('面 21 で LED に 100 Ω', () => {
  it('合格にならず、手がかりの先頭が焼けの文', () => {
    const stage = getStage(21);
    const board = setPartValue(withFixedParts(stage.fixedParts, stage.reference), 'p1', 100);
    const evaluation = evaluateBoard(stage, board);
    expect(evaluation.issues).toEqual([]);
    expect(evaluation.burned.map((b) => b.partId)).toEqual(['p2']);
    expect(measureOutcome(evaluation)).toBe('fail');
    const hints = measureHints(stage, { board, evaluation }, 'fresh');
    expect(hints?.lines[0]).toContain('LED が焼けました');
  });
});
