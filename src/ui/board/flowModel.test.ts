import { describe, expect, it } from 'vitest';
import { flowSpeed, maxFlow, minFlow } from './flowModel';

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
