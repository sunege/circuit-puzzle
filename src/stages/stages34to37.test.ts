// 練習の面 34〜37(T76): 想定解の合格・試作の数値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { addPart } from '../board/model';
import type { BoardState } from '../board/model';
import { measureOscillation } from '../judge/judge';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { validateStage } from './validate';
import { withStageFixtures } from './types';
import type { StageDef } from './types';
import s34 from './data/stage34.json';
import s35 from './data/stage35.json';
import s36 from './data/stage36.json';
import s37 from './data/stage37.json';

const empty: BoardState = { parts: [], wires: [] };
const solution = (stage: StageDef): BoardState => stage.reference;
const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);

function series(stage: StageDef, board: BoardState, k = 0): { t: Float64Array; v: Float64Array } {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  if (!ev.sim) throw new Error('シミュレーションがありません');
  return { t: ev.sim.times as Float64Array, v: readProbe(ev.sim, ev.probes[k]) };
}
/** fromS 以降の最大・最小。 */
function range(t: Float64Array, v: Float64Array, fromS: number): { max: number; min: number } {
  let max = -Infinity;
  let min = Infinity;
  for (let i = 0; i < t.length; i++) {
    if (t[i] < fromS) continue;
    max = Math.max(max, v[i]);
    min = Math.min(min, v[i]);
  }
  return { max, min };
}
/** reference の部品の値を差し替えた盤。 */
function withValue(stage: StageDef, id: string, value: number): BoardState {
  return { ...stage.reference, parts: stage.reference.parts.map((p) => (p.id === id ? { ...p, value } : p)) };
}

describe('練習の面 34〜37 の共通', () => {
  for (const [id, raw] of [[34, s34], [35, s35], [36, s36], [37, s37]] as const) {
    it(`面 ${id}: validateStage を通り、practice・想定解が合格し、goal・hints に「面 N」がない`, () => {
      const stage = validateStage(raw);
      expect(stage.practice).toBe(true);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect([stage.goal, ...stage.hints].join('')).not.toMatch(/面 ?[0-9]/);
      // 答えの一部の固定部品は部品セットへ移した(T260)。面 36・37 は難しいので、答えの一部を固定で置く(T266)
      const allowed = id === 36 ? ['b1', 'q1', 'q2'] : id === 37 ? ['u1', 'u2', 'r1', 'r2'] : ['b1', 'r1', 's1', 'v1'];
      for (const p of stage.fixedParts) expect(allowed).toContain(p.id);
    });
  }
  it('面 34〜37 は部品セットの面で、置き場所の印・上限がない。面 37 は想定解の配線が 2 本', () => {
    for (const id of [34, 35, 36, 37]) {
      const stage = getStage(id);
      expect(stage.kit, `面 ${id}`).toBeDefined();
      expect(stage.slots, `面 ${id}`).toBeUndefined();
      expect(stage.limits, `面 ${id}`).toBeUndefined();
    }
    expect(getStage(37).reference.wires).toHaveLength(2);
  });
});

describe('面 34「速く揺らす」', () => {
  const stage = getStage(34);
  it('想定解は 10 µF。0.5 秒以降の OUT は最大 5.0 V・最小 −4.2 V', () => {
    expect(stage.reference.parts.map((p) => [p.type, p.value])).toEqual([['capacitor', 0.00001], ['inductor', 10], ['resistor', 100]]);
    const { t, v } = series(stage, solution(stage));
    const r = range(t, v, 0.5);
    expect(rel(r.max, 5.0)).toBeLessThan(0.03);
    expect(rel(r.min, -4.2)).toBeLessThan(0.03);
  });
  it('100 µF にすると不合格', () => {
    expect(evaluateBoard(stage, withValue(stage, stage.reference.parts[0].id, 0.0001)).judge?.passed).toBe(false);
  });
});

describe('面 35「倍率を選ぶ」', () => {
  const stage = getStage(35);
  it('想定解は 2 kΩ。0.5 秒以降の OUT は最大 0.378 V・最小 −0.323 V', () => {
    expect(stage.reference.parts.map((p) => [p.type, p.value])).toEqual([['resistor', 2000], ['npn', undefined], ['resistor', 1000], ['capacitor', 0.00001]]);
    const { t, v } = series(stage, solution(stage));
    const r = range(t, v, 0.5);
    expect(rel(r.max, 0.378)).toBeLessThan(0.03);
    expect(rel(r.min, -0.323)).toBeLessThan(0.03);
  });
  it('4.7 kΩ と 1 kΩ は不合格', () => {
    for (const value of [4700, 1000]) expect(evaluateBoard(stage, withValue(stage, stage.reference.parts[0].id, value)).judge?.passed).toBe(false);
  });
});

describe('面 36「揺れの輪を閉じる」', () => {
  const stage = getStage(36);
  it('想定解は約 3.15 Hz・振れ幅 8.79 V', () => {
    const { t, v } = series(stage, solution(stage));
    const o = measureOscillation(t, v, 1);
    expect(o.hz).not.toBeNull();
    expect(rel(o.hz ?? 0, 3.15)).toBeLessThan(0.03);
    expect(rel(o.pp, 8.79)).toBeLessThan(0.02);
  });
  it('想定解のベースの抵抗は 22 kΩ の 2 本、debut で 10 µF を 1 個支給', () => {
    expect(stage.reference.parts.filter((p) => p.type === 'resistor' && p.value === 22000)).toHaveLength(2);
    expect(stage.debut).toEqual({ 'capacitor:0.00001': 1 });
  });
  it('コンデンサなしは「発振していません」(hz が null)で不合格', () => {
    const ev = evaluateBoard(stage, { parts: [], wires: stage.reference.wires });
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.oscillation?.[0].hz).toBeNull();
  });
});

describe('面 37「輪をつなぐ」', () => {
  const stage = getStage(37);
  it('想定解は OUT1・OUT2 とも 5.00 Hz、振れ幅 18.0 V・9.0 V', () => {
    for (const [k, pp] of [[0, 18.0], [1, 9.0]] as const) {
      const { t, v } = series(stage, solution(stage), k);
      const o = measureOscillation(t, v, 1);
      expect(rel(o.hz ?? 0, 5.0)).toBeLessThan(0.02);
      expect(rel(o.pp, pp)).toBeLessThan(0.02);
    }
  });
  it('想定解の部品は 2 個(抵抗・コンデンサは 10 µF)で、opamp 2・抵抗 2 が固定(T266)', () => {
    const fixed = withStageFixtures(stage, empty).parts;
    expect(fixed.filter((p) => p.type === 'opamp')).toHaveLength(2);
    expect(fixed.filter((p) => p.type === 'resistor')).toHaveLength(2);
    expect(fixed).toHaveLength(4);
    const parts = stage.reference.parts;
    expect(parts).toHaveLength(2);
    expect(parts.find((p) => p.type === 'capacitor')?.value).toBe(0.00001);
  });
  it('配線を足さない盤と、片方だけの盤は不合格', () => {
    expect(evaluateBoard(stage, empty).judge?.passed).toBe(false);
    const one: BoardState = { parts: [], wires: [stage.reference.wires[0]] };
    expect(evaluateBoard(stage, one).judge?.passed).toBe(false);
  });
  it('部品セットにない値の部品を置くと弾かれる', () => {
    const b = addPart(empty, { type: 'resistor', x: 0, y: 0, rot: 0, value: 1000 });
    expect(evaluateBoard(stage, b).issues.length).toBeGreaterThan(0);
  });
});
