// ワールド 4 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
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

/** 10 Hz の波の振幅(0.8 秒から後) */
function amplitude(stageId: number, set: Record<string, number> = {}): number {
  const s = explainStage(stageId)!;
  const { ev, sim } = figureSim(s, { kind: 'wave', stage: stageId, show: 'reference', set });
  const { values } = simSeries(s, ev, sim, 'OUT');
  let a = 0;
  let b = 0;
  let n = 0;
  sim.times.forEach((t, i) => {
    if (t <= 0.8) return;
    a += values[i]! * Math.sin(20 * Math.PI * t);
    b += values[i]! * Math.cos(20 * Math.PI * t);
    n++;
  });
  return (2 * Math.hypot(a, b)) / n;
}

/** OUT が 4.5 V を上へ・下へ横切る時刻(fromS より後) */
function crossings(stageId: number, fromS: number, change: Pick<ExplainChange, 'set' | 'remove'> = {}): { up: number[]; down: number[] } {
  const s = explainStage(stageId)!;
  const { ev, sim } = figureSim(s, { kind: 'wave', stage: stageId, show: 'reference', ...change });
  const { values } = simSeries(s, ev, sim, 'OUT');
  const up: number[] = [];
  const down: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const t = sim.times[i]!;
    if (t < fromS) continue;
    if (values[i - 1]! < 4.5 && values[i]! >= 4.5) up.push(t);
    if (values[i - 1]! >= 4.5 && values[i]! < 4.5) down.push(t);
  }
  return { up, down };
}

describe('id 21・22(ステージ 31・32)', () => {
  it('id 21: 680 Ω で約 10 mA、2.2 kΩ で約 3.2 mA。LED は約 2.1 V と約 2.0 V', () => {
    const points: Marker[] = [{ label: 'LED の上', x: 10, y: 7 }];
    expect(line(21, '電流').last * 1000).toBeCloseTo(10.1, 1);
    expect(line(21, '電流', { set: { p1: 2200 } }).last * 1000).toBeCloseTo(3.2, 1);
    expect(line(21, 'LED の上', { points }).last).toBeCloseTo(2.1, 1);
    expect(line(21, 'LED の上', { points, set: { p1: 2200 } }).last).toBeCloseTo(2.03, 1);
  });
  it('id 22: 電源は 8〜10 V、OUT は約 5.1 V で揺れは約 0.01 V', () => {
    const out = line(22, 'OUT', { fromS: 0.1 });
    expect(out.mean).toBeCloseTo(5.1, 1);
    expect(out.max - out.min).toBeCloseTo(0.01, 2);
    expect(at(22, '電源', 0.125)).toBeCloseTo(10, 1);
    expect(at(22, '電源', 0.175)).toBeCloseTo(8, 1);
    // 図の札「抵抗に約 4.9 V」「約 2.9 V」
    expect(at(22, '電源', 0.125) - at(22, 'OUT', 0.125)).toBeCloseTo(4.9, 1);
    expect(at(22, '電源', 0.175) - at(22, 'OUT', 0.175)).toBeCloseTo(2.9, 1);
  });
});

describe('id 23・126(ステージ 33・34)', () => {
  it('id 23: オンで約 0.2 V、ベースが 100 kΩ だと約 4.7 V', () => {
    expect(line(23, 'OUT').min).toBeCloseTo(0.2, 1);
    expect(line(23, 'OUT', { set: { p1: 100000 } }).min).toBeCloseTo(4.7, 1);
  });
  it('id 126: X は約 7.6 → 3.2 V でも、電流は約 13.5 mA のまま', () => {
    expect(at(126, 'X', 0.25)).toBeCloseTo(7.6, 0);
    expect(at(126, 'X', 0.75)).toBeCloseTo(3.2, 1);
    expect(at(126, '電流', 0.25) * 1000).toBeCloseTo(13.5, 1);
    expect(at(126, '電流', 0.75) * 1000).toBeCloseTo(13.5, 1);
  });
  it('id 126: LED なしは約 42 → 15 mA、エミッタが 330 Ω だと約 4.1 mA', () => {
    expect(at(126, '電流', 0.25, { remove: ['p4'] }) * 1000).toBeCloseTo(42, 0);
    expect(at(126, '電流', 0.75, { remove: ['p4'] }) * 1000).toBeCloseTo(15.4, 0);
    expect(line(126, '電流', { set: { p2: 330 } }).last * 1000).toBeCloseTo(4.1, 1);
  });
});

describe('id 35・24(ステージ 35・36)', () => {
  it('id 35: コレクタは約 7.0 V と約 7.6 V、OUT の振幅は約 0.33 V', () => {
    expect(at(35, 'コレクタ', 0.625)).toBeCloseTo(7, 1);
    expect(at(35, 'コレクタ', 0.675)).toBeCloseTo(7.6, 1);
    // 図の札「電流 約 1.05 mA」「約 0.65 mA」: 1 kΩ の電流 [mA] = エミッタの電圧 [V]
    const emitter = line(35, 'エミッタ', { points: [{ label: 'エミッタ', x: 9, y: 8 }], atS: [0.625, 0.675] }).at ?? [];
    expect(Math.abs((emitter[0]?.value ?? 0) - 1.05)).toBeLessThan(0.03);
    expect(Math.abs((emitter[1]?.value ?? 0) - 0.65)).toBeLessThan(0.03);
    expect(amplitude(35)).toBeCloseTo(0.33, 1);
  });
  it('id 24: 約 0.6 V、1 µF では約 0.4 V。中心は約 5 V', () => {
    expect(amplitude(24)).toBeCloseTo(0.6, 1);
    expect(amplitude(24, { p4: 0.000001 })).toBeCloseTo(0.4, 1);
    expect(line(24, 'コレクタ', { fromS: 0.8 }).mean).toBeCloseTo(5, 1);
  });
  it('id 24: 10 kΩ だとコレクタは約 1 V で止まる', () => {
    expect(line(24, 'コレクタ', { set: { p3: 10000 }, fromS: 0.5 }).min).toBeCloseTo(1, 1);
  });
});

describe('id 36・127・25(ステージ 37〜39)', () => {
  it('id 36: 右のベースは 約 0.7 → −8 → −1 V、左のベースは交代のあと約 −7 V', () => {
    expect(at(36, '右のベース', 1.07)).toBeCloseTo(0.7, 1);
    expect(Math.round(at(36, '右のベース', 1.09))).toBe(-8);
    expect(Math.round(at(36, '右のベース', 1.2))).toBe(-1);
    expect(Math.round(at(36, '左のベース', 1.255, { points: [{ label: '左のベース', x: 2, y: 8 }] }))).toBe(-7);
  });
  it('id 36: 1 秒に約 3 回。右がオンになるのは 1.246 秒', () => {
    const { up, down } = crossings(36, 1);
    expect(1 / (up[1]! - up[0]!)).toBeCloseTo(3.1, 1);
    expect(down[0]).toBeCloseTo(1.246, 2);
  });
  it('id 127: 約 8.2 V を約 0.75 秒。10 µF では約 0.34 秒、10 kΩ なしはボタンを離すまで', () => {
    expect(at(127, 'OUT', 0.9)).toBeCloseTo(8.25, 1);
    expect(at(127, '右のベース', 0.52)).toBeCloseTo(-7.7, 1);
    expect(at(127, '右のベース', 0.9)).toBeCloseTo(-2.6, 1);
    expect(crossings(127, 0.6).down[0]! - 0.5).toBeCloseTo(0.75, 1);
    expect(crossings(127, 0.6, { set: { p2: 0.00001 } }).down[0]! - 0.5).toBeCloseTo(0.34, 2);
    expect(crossings(127, 0.45, { remove: ['p3'] }).down[0]).toBeCloseTo(0.55, 2);
  });
  it('id 25: 片側は約 0.34 秒。両方 100 kΩ では約 0.7 Hz、約 0.8 V までしか下がらない', () => {
    const { up, down } = crossings(25, 1);
    expect(down[0]! - up[0]!).toBeCloseTo(0.34, 1);
    expect(1 / (up[1]! - up[0]!)).toBeCloseTo(1.5, 1);
    const both = { set: { p5: 100000, p6: 100000 } };
    const slow = crossings(25, 0.5, both);
    expect(1 / (slow.up[1]! - slow.up[0]!)).toBeCloseTo(0.7, 1);
    expect(at(25, 'OUT', 1.8, both)).toBeCloseTo(0.8, 1);
  });
  it('id 25: 右だけ 100 kΩ にすると、9 V の時間だけが約 0.7 秒に延びる', () => {
    const { up, down } = crossings(25, 0.3, { set: { p6: 100000 } });
    expect(down[0]! - up[0]!).toBeCloseTo(0.72, 1);
    expect(up[1]! - down[0]!).toBeCloseTo(0.32, 1);
  });
});

describe('id 135(ステージ 40)', () => {
  it('押した方を覚える: 0.2 V → 8.2 V → 0.2 V。はなしても変わらない', () => {
    for (const t of [0.3, 1.22, 1.6]) expect(at(135, 'OUT', t)).toBeCloseTo(0.2, 1);
    for (const t of [0.52, 0.7, 0.82, 1]) expect(at(135, 'OUT', t)).toBeCloseTo(8.245, 2);
    expect(at(135, '左のコレクタ', 0.7, { points: [{ label: '左のコレクタ', x: 5, y: 6 }] })).toBeCloseTo(0.2, 1);
  });
  it('OUT から左のベースへ約 0.75 mA(1 kΩ で下がる約 0.75 V と同じ電流)', () => {
    expect((at(135, 'OUT', 0.7) - at(135, 'A', 0.7)) / 10000).toBeCloseTo(0.00075, 5);
  });
  it('右→左なし・100 kΩ は、はなすと戻る。左→右なしは約 8.2 V のまま', () => {
    for (const change of [{ remove: ['p4'] }, { set: { p4: 100000 } }]) {
      expect(at(135, 'OUT', 0.52, change)).toBeGreaterThan(8.8);
      expect(at(135, 'OUT', 0.7, change)).toBeCloseTo(0.2, 1);
    }
    expect((at(135, 'OUT', 0.52, { set: { p4: 100000 } }) - at(135, 'A', 0.52, { set: { p4: 100000 } })) / 100000).toBeCloseTo(0.00008, 5);
    const none = line(135, 'OUT', { remove: ['p3'] });
    expect(none.min).toBeCloseTo(8.2, 1);
    expect(none.max).toBeCloseTo(8.2, 1);
  });
});
