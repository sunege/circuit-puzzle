// ワールド 3 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import { explainStage } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { figureBoard } from '../figure';
import { figureSim, simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

function line(stageId: number, label: string, change: ExplainChange = {}) {
  const found = explainTry(stageId, change).series.find((s) => s.label === label);
  if (!found) throw new Error(`${label} の値がありません`);
  return found;
}

/** 想定解を変えて計算した、時刻 t の値 */
function at(stageId: number, label: string, t: number, change: ExplainChange = {}): number {
  return line(stageId, label, { ...change, atS: [t] }).at![0]!.value;
}

/** fromS より後の最大と最小の差 */
function ripple(stageId: number, label: string, change: ExplainChange = {}): number {
  const s = line(stageId, label, { fromS: 1, ...change });
  return s.max - s.min;
}

/** OUT に含まれる hz の波の振幅(0.25 秒から後) */
function amplitude(hz: number, change: Pick<ExplainChange, 'set' | 'remove'> = {}): number {
  const stage = explainStage(19)!;
  const { ev, sim } = figureSim(stage, { kind: 'wave', stage: 19, show: 'reference', ...change });
  const { values } = simSeries(stage, ev, sim, 'OUT');
  let a = 0;
  let b = 0;
  let n = 0;
  sim.times.forEach((t, i) => {
    if (t <= 0.25) return;
    a += values[i]! * Math.sin(2 * Math.PI * hz * t);
    b += values[i]! * Math.cos(2 * Math.PI * hz * t);
    n++;
  });
  return (2 * Math.hypot(a, b)) / n;
}

/** 想定解の部品の値 */
function value(stageId: number, part: string): number {
  return figureBoard(explainStage(stageId)!, { kind: 'circuit', stage: stageId, show: 'reference' }).parts.find((p) => p.id === part)!.value!;
}

describe('id 16(ステージ 25)', () => {
  it('電流は約 5 mA → 約 32 mA → 約 50 mA', () => {
    expect(at(16, '電流', 0.51) * 1000).toBeCloseTo(5.2, 0);
    expect(at(16, '電流', 0.6) * 1000).toBeCloseTo(31.7, 0);
    expect(at(16, '電流', 1.5) * 1000).toBeCloseTo(50, 0);
  });
  it('コイルの電圧は約 4.5 V → 約 1.8 V → 0 V', () => {
    const points = [{ label: 'コイルの上', x: 10, y: 7 }];
    expect(at(16, 'コイルの上', 0.51, { points })).toBeCloseTo(4.5, 1);
    expect(at(16, 'コイルの上', 0.6, { points })).toBeCloseTo(1.8, 1);
    expect(at(16, 'コイルの上', 1.5, { points })).toBeCloseTo(0, 1);
  });
});

describe('id 17(ステージ 26)', () => {
  it('切る前は約 90 mA、0.05 秒後に約 49 mA、0.1 秒後に約 26 mA', () => {
    expect(at(17, '電流', 0.9) * 1000).toBeCloseTo(90, 0);
    expect(at(17, '電流', 1.05) * 1000).toBeCloseTo(49, 0);
    expect(at(17, '電流', 1.1) * 1000).toBeCloseTo(25.6, 0);
  });
  it('コイルの左: 想定解は約 −1.6 V、ダイオードなしでは約 −1800 V', () => {
    expect(line(17, 'コイルの左').min).toBeCloseTo(-1.6, 1);
    expect(Math.round(line(17, 'コイルの左', { remove: ['p1'] }).min / 100)).toBe(-18);
  });
});

describe('id 34・18(ステージ 27・28)', () => {
  it('id 34: 最初の谷は約 −4.2 V。1 往復(0.563 秒の山まで)は約 1/16 秒', () => {
    expect(line(34, 'OUT').min).toBeCloseTo(-4.2, 1);
    const top = line(34, 'OUT', { fromS: 0.55, toS: 0.58 }).max;
    expect(at(34, 'OUT', 0.5 + 1 / 16)).toBeCloseTo(top, 1);
  });
  it('id 18: 約 −3.0 → 1.8 → −1.1 V。0.555 秒にはほぼ 0 V', () => {
    expect(at(18, 'OUT', 0.6)).toBeCloseTo(-3, 1);
    expect(at(18, 'OUT', 0.7)).toBeCloseTo(1.8, 1);
    expect(at(18, 'OUT', 0.8)).toBeCloseTo(-1.1, 1);
    expect(Math.abs(at(18, 'OUT', 0.555))).toBeLessThan(0.1);
  });
  it('id 18: 0.555 秒のコイルの電流は約 12 mA(100 Ω に約 1.2 V)', () => {
    expect(at(18, '抵抗の上', 0.555, { points: [{ label: '抵抗の上', x: 7, y: 6 }] })).toBeCloseTo(1.2, 1);
  });
  it('id 18: 1 H では約 −0.8 V まで', () => {
    expect(line(18, 'OUT', { set: { p2: 1 } }).min).toBeCloseTo(-0.8, 1);
  });
});

describe('id 19(ステージ 29)', () => {
  it('50 Hz の波: コイルだけで約 0.3 V、コンデンサも置くと約 0.08 V、10 µF では約 0.3 V', () => {
    expect(amplitude(50, { remove: ['p2'] })).toBeCloseTo(0.3, 1);
    expect(amplitude(50)).toBeCloseTo(0.08, 2);
    expect(amplitude(50, { set: { p2: 0.00001 } })).toBeCloseTo(0.3, 1);
  });
  it('4 Hz の波: 想定解は約 2 V のまま、コイルが 10 H だと約 0.8 V', () => {
    expect(Math.abs(amplitude(4) - 2)).toBeLessThan(0.1);
    expect(amplitude(4, { set: { p1: 10 } })).toBeCloseTo(0.8, 1);
  });
  it('インダクタンス × 容量 が id 34(ステージ 27)と同じ', () => {
    expect(value(19, 'p1') * value(19, 'p2')).toBeCloseTo(value(34, 'p1') * value(34, 'p2'), 8);
  });
});

describe('id 20(ステージ 30)', () => {
  it('リップル: コイルの手前 約 0.19 V、OUT 約 0.02 V', () => {
    expect(ripple(20, 'コイルの手前')).toBeCloseTo(0.19, 2);
    expect(ripple(20, 'OUT')).toBeCloseTo(0.02, 2);
  });
  it('2 個目なしは約 0.16 V、2 個目が 100 µF だと約 0.24 V に増える', () => {
    expect(ripple(20, 'OUT', { remove: ['p7'] })).toBeCloseTo(0.16, 2);
    expect(ripple(20, 'OUT', { set: { p7: 0.0001 } })).toBeCloseTo(0.24, 2);
  });
  it('コイルも 2 個目もない形(id 10(ステージ 17)の 1000 µF だけ)は約 0.17 V', () => {
    expect(ripple(10, 'OUT', { remove: ['p6'], fromS: 0.5 })).toBeCloseTo(0.17, 2);
    expect(explainStage(10)!.fixedParts.find((p) => p.type === 'acSource')!.params).toMatchObject(explainStage(20)!.fixedParts.find((p) => p.type === 'acSource')!.params!);
  });
  it('インダクタンス × 容量 が id 18(ステージ 28)と同じ', () => {
    expect(value(20, 'p6') * value(20, 'p7')).toBeCloseTo(value(18, 'p1') * value(18, 'p2'), 8);
  });
});

describe('id 134(ステージ 30)', () => {
  /** 0.1 秒から後の、hz の波の振幅 */
  function left(hz: number, set: Record<string, number> = {}): number {
    const stage = explainStage(134)!;
    const { ev, sim } = figureSim(stage, { kind: 'wave', stage: 134, show: 'reference', set });
    const { values } = simSeries(stage, ev, sim, 'OUT');
    let a = 0;
    let b = 0;
    let n = 0;
    sim.times.forEach((t, i) => {
      if (t <= 0.1 + 1e-9) return;
      a += values[i]! * Math.sin(2 * Math.PI * hz * t);
      b += values[i]! * Math.cos(2 * Math.PI * hz * t);
      n++;
    });
    return (2 * Math.hypot(a, b)) / n;
  }

  it('ハムは約 0.3 V に減り、10 Hz は約 2 V、150 Hz は約 1 V のまま', () => {
    expect(left(50)).toBeCloseTo(0.34, 1);
    expect(left(10)).toBeCloseTo(2, 1);
    expect(left(150)).toBeCloseTo(1, 1);
  });
  it('22 µF ではハムが約 1.7 V 残り、1 kΩ では 10 Hz が約 1.7 V・150 Hz が約 0.6 V に減る', () => {
    expect(left(50, { p3: 0.000022 })).toBeCloseTo(1.66, 1);
    expect(left(10, { p1: 1000 })).toBeCloseTo(1.67, 1);
    expect(left(150, { p1: 1000 })).toBeCloseTo(0.61, 1);
  });
  it('表の通しにくさ(2πfL と 1 ÷ 2πfC)と、22 µF で打ち消し合う約 34 Hz', () => {
    const [l, c] = [value(134, 'p2'), value(134, 'p3')];
    const rows = [[10, 63, 1592], [50, 314, 318], [150, 942, 106]] as const;
    for (const [hz, xl, xc] of rows) {
      expect(Math.round(2 * Math.PI * hz * l)).toBe(xl);
      expect(Math.round(1 / (2 * Math.PI * hz * c))).toBe(xc);
    }
    expect(1 / (2 * Math.PI * Math.sqrt(l * 0.000022))).toBeCloseTo(34, 0);
  });
});
