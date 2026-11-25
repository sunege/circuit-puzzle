import { describe, expect, it } from 'vitest';
import { solveLinear } from './linalg';
import { createSystem, stampCurrent, stampResistor, stampVccs } from './stamps';

describe('stampVccs(電圧制御電流源)', () => {
  it('1 mA を 1 kΩ に流した 1 V で、2 mS の電流源が 2 kΩ に 4 V を作る', () => {
    // 節点 1: 1 mA を流し込み、1 kΩ で接地 → v1 = 1 V
    // 節点 2: gm·v1 = 2 mA を接地から流し込み、2 kΩ で接地 → v2 = 4 V
    const sys = createSystem(3);
    stampCurrent(sys, 0, 1, 1e-3);
    stampResistor(sys, 1, 0, 1000);
    stampVccs(sys, 0, 2, 1, 0, 2e-3);
    stampResistor(sys, 2, 0, 2000);
    const x = solveLinear(sys.G, sys.b);
    expect(x[0]).toBeCloseTo(1, 12);
    expect(x[1]).toBeCloseTo(4, 12);
  });

  it('向きを逆にすると(節点 2 から引き出す)−4 V', () => {
    const sys = createSystem(3);
    stampCurrent(sys, 0, 1, 1e-3);
    stampResistor(sys, 1, 0, 1000);
    stampVccs(sys, 2, 0, 1, 0, 2e-3);
    stampResistor(sys, 2, 0, 2000);
    const x = solveLinear(sys.G, sys.b);
    expect(x[1]).toBeCloseTo(-4, 12);
  });

  it('制御電圧を差(v1 − v2)で取る: 自分の節点を引く負帰還', () => {
    // 節点 1 = 1 V(上と同じ)。節点 2 に gm·(v1 − v2) を流し込み、R で接地
    // v2 = gm·R·(v1 − v2) → v2 = gm·R/(1 + gm·R)·v1。gm = 1 mS、R = 3 kΩ → 0.75 V
    const sys = createSystem(3);
    stampCurrent(sys, 0, 1, 1e-3);
    stampResistor(sys, 1, 0, 1000);
    stampVccs(sys, 0, 2, 1, 2, 1e-3);
    stampResistor(sys, 2, 0, 3000);
    const x = solveLinear(sys.G, sys.b);
    expect(x[1]).toBeCloseTo(0.75, 12);
  });

  it('自分の電圧で自分から引き出すと、並列のコンダクタンスと同じ', () => {
    // 節点 1 に 1 mA、1 kΩ と gm = 1 mS(v1 で節点 1 から接地へ)→ v1 = 1 mA / 2 mS = 0.5 V
    const sys = createSystem(2);
    stampCurrent(sys, 0, 1, 1e-3);
    stampResistor(sys, 1, 0, 1000);
    stampVccs(sys, 1, 0, 1, 0, 1e-3);
    const x = solveLinear(sys.G, sys.b);
    expect(x[0]).toBeCloseTo(0.5, 12);
  });
});
