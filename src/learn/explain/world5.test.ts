// ワールド 5 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import type { Marker } from '../../board/model';
import { explainStage } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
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

/** label の線が level を横切る時刻 */
function crossings(stageId: number, label: string, level: number, change: Pick<ExplainChange, 'set' | 'remove'> = {}): number[] {
  const s = explainStage(stageId)!;
  const { ev, sim } = figureSim(s, { kind: 'wave', stage: stageId, show: 'reference', ...change });
  const { values } = simSeries(s, ev, sim, label);
  return [...sim.times].filter((_, i) => i > 0 && values[i - 1]! < level !== values[i]! < level);
}

/** 最後の 1 周期から出した周波数 [Hz] */
function hz(stageId: number, label: string, change: Pick<ExplainChange, 'set' | 'remove'> = {}): number {
  const t = crossings(stageId, label, 0, change);
  return 1 / (t[t.length - 1]! - t[t.length - 3]!);
}

describe('id 26・27(ステージ 40・41)', () => {
  it('id 26: 3 倍。4.7 kΩ で 5.7 倍、1 kΩ なしで 1 倍、2 kΩ なしで ±9 V', () => {
    expect(line(26, 'OUT').max).toBeCloseTo(3, 2);
    expect(line(26, 'OUT', { set: { p2: 4700 } }).max).toBeCloseTo(5.7, 2);
    expect(line(26, 'OUT', { remove: ['p3'] }).max).toBeCloseTo(1, 2);
    expect(line(26, 'OUT', { remove: ['p2'] }).max).toBeCloseTo(9, 2);
  });
  it('id 27: − は 0 V のまま。0.125 秒で −1.5 V、0.625 秒で −2.5 V', () => {
    const points: Marker[] = [{ label: '−', x: 8, y: 4 }];
    expect(line(27, '−', { points }).max).toBeCloseTo(0, 3);
    expect(at(27, 'OUT', 0.125)).toBeCloseTo(-1.5, 2);
    expect(at(27, 'OUT', 0.625)).toBeCloseTo(-2.5, 2);
    expect(line(27, 'OUT', { remove: ['p3'] }).max).toBeCloseTo(2, 2);
    expect(line(27, 'OUT', { remove: ['p2'] }).max).toBeCloseTo(0.5, 2);
  });
});

describe('id 147(ステージ 44)', () => {
  const points: Marker[] = [{ label: '−', x: 8, y: 4 }];
  it('− は 0 V のまま。入力 1 V で −3 V、−1 V で 3 V', () => {
    expect(line(147, '−', { points }).max).toBeCloseTo(0, 3);
    expect(at(147, 'OUT', 0.05)).toBeCloseTo(-3, 2);
    expect(at(147, 'OUT', 0.15)).toBeCloseTo(3, 2);
  });
  it('入力側 4.7 kΩ で約 6.4 倍、出力側 4.7 kΩ で 0.47 倍、出力側なしで ±9 V', () => {
    expect(line(147, 'OUT', { set: { p2: 4700 } }).max).toBeCloseTo(6.38, 2);
    expect(line(147, 'OUT', { set: { p3: 4700 } }).max).toBeCloseTo(0.47, 2);
    expect(line(147, 'OUT', { remove: ['p3'] }).max).toBeCloseTo(9, 2);
    expect(line(147, '−', { points, remove: ['p3'] }).max).toBeCloseTo(1, 2);
  });
});

describe('id 148(ステージ 49)', () => {
  const points: Marker[] = [{ label: '境目', x: 3, y: 5 }];
  it('境目は 4.5 V(2 本とも 4.7 kΩ でも同じ)。上 22 kΩ で約 2.8 V、下 22 kΩ で約 6.2 V', () => {
    expect(line(148, '境目', { points }).last).toBeCloseTo(4.5, 2);
    expect(line(148, '境目', { points, set: { p1: 4700, p2: 4700 } }).last).toBeCloseTo(4.5, 2);
    expect(line(148, '境目', { points, set: { p1: 22000 } }).last).toBeCloseTo(2.81, 2);
    expect(line(148, '境目', { points, set: { p2: 22000 } }).last).toBeCloseTo(6.19, 2);
  });
  it('入力 3.6 V で −9 V、5.4 V で 9 V', () => {
    [[0.4, 3.6, -9], [0.6, 5.4, 9]].forEach(([t, input, out]) => {
      expect(at(148, '入力', t!)).toBeCloseTo(input!, 2);
      expect(at(148, 'OUT', t!)).toBeCloseTo(out!, 1);
    });
  });
});

describe('id 128・28・129(ステージ 42〜44)', () => {
  it('id 128: オペアンプは約 1.7 V を出し、OUT は 1 V。使わない側は −9 V', () => {
    const points: Marker[] = [{ label: '上', x: 9, y: 3 }, { label: '下', x: 11, y: 8 }];
    expect(at(128, 'OUT', 0.125)).toBeCloseTo(1, 2);
    expect(at(128, 'OUT', 0.375)).toBeCloseTo(1, 2);
    expect(at(128, '上', 0.125, { points })).toBeCloseTo(1.7, 1);
    expect(at(128, '上', 0.375, { points })).toBeCloseTo(-9, 1);
    expect(at(128, '下', 0.375, { points })).toBeCloseTo(1.7, 1);
  });
  it('id 128: 上を外すと約 0.33 V、下を外すと約 −0.33 V、22 kΩ で 2.2 倍', () => {
    expect(at(128, 'OUT', 0.125, { remove: ['p2'] })).toBeCloseTo(0.33, 2);
    expect(at(128, 'OUT', 0.375, { remove: ['p4'] })).toBeCloseTo(-0.33, 2);
    expect(at(128, 'OUT', 0.375, { set: { p6: 22000 } })).toBeCloseTo(2.2, 2);
  });
  it('id 28: 2.5 V。47 kΩ で約 0.53 V、100 µF で 0.25 V', () => {
    expect(line(28, 'OUT').min).toBeCloseTo(-2.5, 2);
    expect(line(28, 'OUT', { set: { p2: 47000 } }).min).toBeCloseTo(-0.53, 2);
    expect(line(28, 'OUT', { set: { p3: 0.0001 } }).min).toBeCloseTo(-0.25, 2);
  });
  it('id 129: 高さは 2.25・4.5・6.75 V(4 本とも 22 kΩ でも同じ)。入力は 0.9・3.6・5.4・8.1 V', () => {
    const points: Marker[] = [{ label: '上', x: 3, y: 2 }, { label: '中', x: 3, y: 6 }, { label: '下', x: 3, y: 10 }, { label: '入力', x: 6, y: 12 }];
    const sets: Record<string, number>[] = [{}, { p1: 22000, p2: 22000, p3: 22000, p4: 22000 }];
    for (const set of sets) {
      expect(line(129, '下', { points, set }).last).toBeCloseTo(2.25, 2);
      expect(line(129, '中', { points, set }).last).toBeCloseTo(4.5, 2);
      expect(line(129, '上', { points, set }).last).toBeCloseTo(6.75, 2);
    }
    [0.1, 0.4, 0.6, 0.9].forEach((t, lit) => {
      expect(at(129, '入力', t, { points })).toBeCloseTo(9 * t, 2);
      expect(['OUT1', 'OUT2', 'OUT3'].filter((label) => at(129, label, t) > 0)).toHaveLength(lit);
    });
  });
});

describe('id 29・130(ステージ 45・46)', () => {
  it('id 29: 切り替わりは 0.301 秒。+ は約 0.3 V から約 −3 V へ', () => {
    const points: Marker[] = [{ label: '+', x: 7, y: 6 }];
    expect(crossings(29, 'OUT', 0)[0]).toBeCloseTo(0.301, 3);
    expect(at(29, '入力', 0.299)).toBeCloseTo(-1.6, 1);
    expect(at(29, '入力', 0.325)).toBeCloseTo(-1.7, 1);
    expect(at(29, '+', 0.299, { points })).toBeCloseTo(0.3, 1);
    expect(at(29, '+', 0.325, { points })).toBeCloseTo(-3, 1);
  });
  it('id 29: 入力は −1.9 V を 3 回横切るが、OUT は 1 回だけ切り替わる', () => {
    const inside = (t: number): boolean => t > 0.25 && t < 0.35;
    expect(crossings(29, '入力', (-9 * 10) / 47).filter(inside)).toHaveLength(3);
    expect(crossings(29, 'OUT', 0).filter(inside)).toHaveLength(1);
  });
  it('id 29: 戻さないと 0 V を通るころに 3 回ずつ、戻すと 1 回ずつ。10 kΩ で戻すと 9 V のまま', () => {
    const counts = (times: number[]): number[] => [0.25, 0.5, 0.75].map((s) => times.filter((t) => Math.abs(t - s) < 0.06).length);
    expect(counts(crossings(29, 'OUT', 0, { remove: ['p3'] }))).toEqual([3, 3, 3]);
    expect(counts(crossings(29, 'OUT', 0))).toEqual([1, 1, 1]);
    expect(line(29, 'OUT', { set: { p3: 10000 } }).min).toBeCloseTo(9, 2);
  });
  it('id 130: 約 7.2 Hz・約 2.2 V。2 個とも 1 µF で約 16 Hz', () => {
    expect(hz(130, 'OUT')).toBeCloseTo(7.2, 0);
    expect(line(130, 'OUT', { fromS: 2 }).max).toBeCloseTo(2.25, 1);
    expect(hz(130, 'OUT', { set: { p1: 0.000001, p3: 0.000001 } })).toBeCloseTo(16, 0);
  });
  it('id 130: 並列だけ 1 µF で約 4.3 V、4.7 µF で波が消える', () => {
    expect(line(130, 'OUT', { set: { p1: 0.000001 }, fromS: 2 }).max).toBeCloseTo(4.3, 0);
    const dead = line(130, 'OUT', { set: { p1: 0.0000047 }, fromS: 2 });
    expect(dead.max - dead.min).toBeLessThan(0.001);
  });
});

describe('id 37・30(ステージ 47・48)', () => {
  it('id 37: 約 5 Hz、20 kΩ で約 2.5 Hz。三角波は ±4.5 V のまま', () => {
    expect(hz(37, 'OUT1')).toBeCloseTo(5, 1);
    expect(hz(37, 'OUT1', { set: { p5: 20000 } })).toBeCloseTo(2.5, 1);
    expect(line(37, 'OUT2', { set: { p5: 20000 } }).max).toBeCloseTo(4.5, 1);
  });
  it('id 30: 約 2.3 Hz・±4.5 V。10 µF で約 5 Hz、4.7 kΩ で約 ±2.1 V', () => {
    expect(hz(30, 'OUT1')).toBeCloseTo(2.3, 1);
    expect(line(30, 'OUT2').max).toBeCloseTo(4.5, 1);
    expect(hz(30, 'OUT1', { set: { p6: 0.00001 } })).toBeCloseTo(5, 1);
    expect(line(30, 'OUT2', { set: { p6: 0.00001 } }).max).toBeCloseTo(4.5, 1);
    expect(line(30, 'OUT2', { set: { p4: 4700 } }).max).toBeCloseTo(2.1, 1);
    expect(hz(30, 'OUT1', { set: { p4: 4700 } })).toBeGreaterThan(4);
  });
  it('id 30: 反転の直前の OUT2 は約 4.1 V、直後は OUT1 が 9 V', () => {
    expect(at(30, 'OUT2', 0.54)).toBeCloseTo(4.13, 1);
    expect(at(30, 'OUT1', 0.54)).toBeCloseTo(-9, 1);
    expect(at(30, 'OUT1', 0.56)).toBeCloseTo(9, 1);
  });
});

describe('id 136(ステージ 45)', () => {
  const points: Marker[] = [{ label: '出力', x: 7, y: 5 }];
  it('ためる時の出力は約 3.8 V(OUT より 0.7 V 高い)、保つ時は −9 V', () => {
    expect(at(136, '出力', 0.6, { points })).toBeCloseTo(3.8, 1);
    expect(at(136, '出力', 0.6, { points }) - at(136, 'OUT', 0.6)).toBeCloseTo(0.7, 1);
    expect(at(136, '出力', 0.75, { points })).toBeCloseTo(-9, 1);
    expect(at(136, '入力', 0.75)).toBeCloseTo(0, 2);
  });
  it('約 3.6 V から最後は約 3.3 V。1 µF では約 2 V、コンデンサなしでは 0 V に戻る', () => {
    expect(line(136, 'OUT').max).toBeCloseTo(3.57, 1);
    expect(line(136, 'OUT').last).toBeCloseTo(3.27, 1);
    expect(line(136, 'OUT', { set: { p3: 0.000001 } }).last).toBeCloseTo(1.99, 1);
    expect(at(136, 'OUT', 0.75, { remove: ['p3'] })).toBeCloseTo(0, 2);
  });
});

describe('id 137(ステージ 48)', () => {
  const points: Marker[] = [{ label: '高い方', x: 3, y: 4 }, { label: '低い方', x: 3, y: 7 }];
  it('はしごは 3 V と 6 V(3 本とも 22 kΩ でも同じ)。真ん中だけ 22 kΩ で約 2.1〜6.9 V', () => {
    const sets: Record<string, number>[] = [{}, { p1: 22000, p2: 22000, p3: 22000 }];
    for (const set of sets) {
      expect(at(137, '低い方', 0.5, { points, set })).toBeCloseTo(3, 2);
      expect(at(137, '高い方', 0.5, { points, set })).toBeCloseTo(6, 2);
    }
    expect(at(137, '低い方', 0.5, { points, set: { p2: 22000 } })).toBeCloseTo(2.14, 1);
    expect(at(137, '高い方', 0.5, { points, set: { p2: 22000 } })).toBeCloseTo(6.86, 1);
  });
  it('入力 1.8・4.5・7.2 V のうち 4.5 V だけ約 3.5 V。外れると X は約 −8.1 V', () => {
    [[0.2, 1.8, 0, -8.1], [0.5, 4.5, 3.48, 5.5], [0.8, 7.2, 0, -8.1]].forEach(([t, input, out, x]) => {
      expect(at(137, '入力', t!)).toBeCloseTo(input!, 2);
      expect(at(137, 'OUT', t!)).toBeCloseTo(out!, 1);
      expect(at(137, 'X', t!)).toBeCloseTo(x!, 1);
    });
  });
  it('上のダイオードなしは 7.2 V でも、下のダイオードなしは 1.8 V でも光る', () => {
    expect(at(137, 'OUT', 0.8, { remove: ['p6'] })).toBeCloseTo(3.48, 1);
    expect(at(137, 'OUT', 0.2, { remove: ['p6'] })).toBeCloseTo(0, 1);
    expect(at(137, 'OUT', 0.2, { remove: ['p7'] })).toBeCloseTo(3.48, 1);
    expect(at(137, 'OUT', 0.8, { remove: ['p7'] })).toBeCloseTo(0, 1);
  });
});
