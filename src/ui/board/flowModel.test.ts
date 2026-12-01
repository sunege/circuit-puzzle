import { describe, expect, it } from 'vitest';
import { flowSource, flowSpeed, maxFlow, minFlow } from './flowModel';
import { evaluateBoard } from '../../stages/evaluate';
import { getStage } from '../../stages/index';
import { withPlayerFixtures } from '../../stages/types';

describe('flowSpeed', () => {
  it('I_max で 120、I_min で 20、下回ると 0', () => {
    const iMax = 0.01;
    expect(flowSpeed(iMax, iMax)).toBeCloseTo(120);
    expect(flowSpeed(minFlow(iMax), iMax)).toBeCloseTo(20);
    expect(flowSpeed(minFlow(iMax) * 0.5, iMax)).toBe(0);
    expect(flowSpeed(0, iMax)).toBe(0);
  });
  it('向きによらず大きさだけで決まる', () => {
    expect(flowSpeed(-0.005, 0.01)).toBeCloseTo(flowSpeed(0.005, 0.01));
  });
  it('対数で中ほど', () => {
    // I_min = 1e-5, I_max = 1e-2 → 1e-3.5 付近で半分
    expect(flowSpeed(10 ** -3.5, 0.01)).toBeCloseTo(70);
  });
  it('電流がほぼ 0 の回路は全部止まる', () => {
    expect(flowSpeed(1e-9, 1e-9)).toBe(0);
  });
});

describe('maxFlow', () => {
  it('maxFlow は絶対値の最大', () => {
    const seg = { wireId: 'a', from: { x: 0, y: 0 }, to: { x: 1, y: 0 } };
    expect(maxFlow([[{ ...seg, amps: -3 }], [{ ...seg, amps: 2 }]])).toBe(3);
  });
});

describe('flowSource の端子の線(T158)', () => {
  it('lead: の区間が入り、時刻が変わっても並びが同じ。箱の中の部品は出ない', () => {
    const stage = getStage(8);
    const ev = evaluateBoard(stage, stage.reference);
    const src = flowSource(stage, stage.reference, ev);
    if (!src) throw new Error('flowSource がありません');
    const ids = (f: readonly { wireId: string }[]) => f.map((s) => s.wireId);
    expect(ids(src.segments).some((id) => id.startsWith('lead:'))).toBe(true);
    expect(ids(src.at(0.5))).toEqual(ids(src.segments));
    expect(ids(src.wiresAt(0.5)).some((id) => id.startsWith('lead:'))).toBe(false);
    expect(src.wiresAt(0.5)).toBe(src.wiresAt(0.5));

    const box = getStage(44);
    const bev = evaluateBoard(box, withPlayerFixtures(box, box.reference));
    const bsrc = flowSource(box, withPlayerFixtures(box, box.reference), bev);
    if (!bsrc) throw new Error('箱の面の flowSource がありません');
    expect(ids(bsrc.segments).some((id) => id.startsWith('lead:box-'))).toBe(false);
  });
});
