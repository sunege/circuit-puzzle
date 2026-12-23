import { describe, expect, it } from 'vitest';
import { PART_TYPES } from '../board/catalog';
import { simulate } from '../sim/transient';
import { readProbe } from '../sim/probe';
import { debutCardTypes, demoSeries, nextPreview, PART_CARDS } from './partCards';
import type { DemoSpec } from './partCards';

const demoOf = (type: keyof typeof PART_CARDS): DemoSpec => {
  const d = PART_CARDS[type].demo;
  if (!d) throw new Error('demo がない');
  return d;
};

const valueAt = (d: DemoSpec, t: number): number => {
  const r = simulate(d.netlist, { duration: d.durationS, dt: d.dt });
  const v = readProbe(r, d.probe);
  return v[Math.round(t / (d.dt ?? 1e-3))];
};

describe('PART_CARDS', () => {
  it('全種類のカードがあり、lead と points が空でない', () => {
    for (const type of PART_TYPES) {
      expect(PART_CARDS[type].lead.length).toBeGreaterThan(0);
      expect(PART_CARDS[type].points.length).toBeGreaterThan(0);
    }
  });

  it('PNP: 上側のスイッチ。入力が 5 V の間は 0 V、0 V の間は約 4.8 V', () => {
    expect(valueAt(demoOf('pnp'), 0.25)).toBeCloseTo(0, 2);
    expect(valueAt(demoOf('pnp'), 0.75)).toBeCloseTo(4.795, 2);
  });

  it('コンデンサ: 1 秒で約 63%(3.16 V)', () => {
    expect(valueAt(demoOf('capacitor'), 1)).toBeGreaterThan(3.16 * 0.98);
    expect(valueAt(demoOf('capacitor'), 1)).toBeLessThan(3.16 * 1.02);
  });

  it('インダクタ: 0.1 秒で 31.6 mA', () => {
    const i = valueAt(demoOf('inductor'), 0.1);
    expect(i).toBeGreaterThan(0.0316 * 0.97);
    expect(i).toBeLessThan(0.0316 * 1.03);
  });

  it('ダイオード: 正の半分だけが残る', () => {
    const s = demoSeries(demoOf('diode'));
    expect(Math.max(...s)).toBeGreaterThan(4);
    expect(Math.min(...s)).toBeGreaterThan(-0.1);
  });

  it('ツェナー: 最大 5.1〜5.3 V', () => {
    const max = Math.max(...demoSeries(demoOf('zener'), 400));
    expect(max).toBeGreaterThanOrEqual(5.1);
    expect(max).toBeLessThanOrEqual(5.3);
  });

  it('ラッチ(T382): SR は 0.5 秒で 1・2 秒で 0、D は 1 秒の値を覚える、D-FF は CK が下がるたびに入れかわる', () => {
    const bits = (type: 'srLatch' | 'dLatch' | 'dFlipFlop', ts: number[]): number[] => ts.map((t) => (valueAt(demoOf(type), t) > 2.5 ? 1 : 0));
    expect(bits('srLatch', [0.25, 0.65, 1.5, 2.15, 2.8])).toEqual([0, 1, 1, 0, 0]);
    expect(bits('dLatch', [0.2, 0.6, 0.9, 1.4, 1.9])).toEqual([1, 0, 1, 1, 1]);
    expect(bits('dFlipFlop', [0.25, 0.75, 1.25, 1.75, 2.75, 3.75])).toEqual([0, 1, 1, 0, 1, 0]);
  });
});

describe('debutCardTypes / nextPreview', () => {
  it('初登場の面の支給だけカードを開く', () => {
    expect(debutCardTypes({ 'capacitor:0.0001': 1 }, 6)).toEqual(['capacitor']);
    expect(debutCardTypes({ 'capacitor:0.0001': 1 }, 7)).toEqual([]);
    expect(debutCardTypes({}, 6)).toEqual([]);
    // id 149 は 3 種類。支給の順に 1 枚ずつ開く
    expect(debutCardTypes({ gateAnd: 1, gateOr: 1, gateNot: 1 }, 149)).toEqual(['gateAnd', 'gateOr', 'gateNot']);
  });

  it('面 5 の次は面 38、その次は面 122(どちらも新しい部品なし)、その次は面 6 とコンデンサ。最後の面は出さない', () => {
    expect(nextPreview(5)?.id).toBe(38);
    expect(nextPreview(5)?.newPart).toBeNull();
    expect(nextPreview(38)?.id).toBe(122);
    expect(nextPreview(38)?.newPart).toBeNull();
    expect(nextPreview(122)?.id).toBe(6);
    expect(nextPreview(122)?.newPart).toBe('capacitor');
    expect(nextPreview(47)?.id).toBe(50);
    expect(nextPreview(54)?.id).toBe(55);
    expect(nextPreview(54)?.newPart).toBe('pnp');
    expect(nextPreview(58)?.id).toBe(60);
    expect(nextPreview(64)?.id).toBe(65);
    expect(nextPreview(64)?.newPart).toBe('nmos');
    expect(nextPreview(66)?.id).toBe(67);
    expect(nextPreview(67)?.id).toBe(149);
    expect(nextPreview(67)?.newPart).toBe('gateAnd');
    expect(nextPreview(149)?.id).toBe(68);
    expect(nextPreview(149)?.newPart).toBe('gateNand');
    expect(nextPreview(133)?.id).toBe(139);
    expect(nextPreview(133)?.newPart).toBeNull();
    expect(nextPreview(139)?.id).toBe(72);
    expect(nextPreview(139)?.newPart).toBe('transformer');
    expect(nextPreview(98)?.id).toBe(99);
    expect(nextPreview(99)?.newPart).toBe('multiplier');
    expect(nextPreview(115)?.id).toBe(116);
    expect(nextPreview(120)).toBeNull();
  });
});
