// キャリアのある面(T219): 刻み 1e-6・envelope の判定。仮の面(この中だけ)は T218 の AM の信号源を使う。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getTarget, getReferenceWave } from './target';
import { validateStage } from './validate';
import { carrierTestRaw } from './carrierTestStage';
import type { StageDef } from './types';

const stage: StageDef = validateStage(carrierTestRaw());
const withCap = (farads: number | null): BoardState =>
  withFixedParts(stage.fixedParts, { parts: farads === null ? [] : [{ id: 'c1', type: 'capacitor', x: 5, y: 6, rot: 90, value: farads }], wires: [] }, stage.fixedWires);

describe('刻み 1e-6 の検証(T219)', () => {
  it('dtS 1e-6・durationS 0.03 は通る', () => {
    expect(stage.dtS).toBe(1e-6);
    expect(stage.judge).toEqual({ type: 'envelope', tolerance: 0.05, fromS: 0.01 });
  });
  it('durationS 0.04(4 万ステップ)は拒む', () => {
    expect(() => validateStage({ ...carrierTestRaw(), durationS: 0.04 })).toThrow('durationS');
  });
  it('envelope の tolerance が数でないと拒む', () => {
    expect(() => validateStage({ ...carrierTestRaw(), judge: { type: 'envelope', tolerance: '0.05' } })).toThrow('judge.tolerance');
    expect(() => validateStage({ ...carrierTestRaw(), judge: { type: 'envelope' } })).toThrow('judge.tolerance');
  });
  it('一覧にない刻みは拒む', () => {
    expect(() => validateStage({ ...carrierTestRaw(), dtS: 2e-6 })).toThrow('dtS');
  });
});

describe('仮の面: アンテナ → 4.7 kΩ → 2.2 mH + C(T219)', () => {
  const target = getTarget(stage);
  it('目標に 200 区間の包絡線がある', () => {
    expect(target.envelope?.length).toBe(1);
    expect(target.envelope?.[0].hi.length).toBe(200);
    expect(target.samples[0].length).toBe(200);
    const hi = Math.max(...(target.envelope?.[0].hi ?? []));
    expect(hi).toBeGreaterThan(2.0);
    expect(hi).toBeLessThan(2.7);
  });

  const errorOf = (farads: number | null): number => {
    const ev = evaluateBoard(stage, withCap(farads));
    expect(ev.issues).toEqual([]);
    return ev.judge?.error ?? NaN;
  };
  it('想定解 0.47 µF は誤差 0 で合格', () => {
    const ev = evaluateBoard(stage, withCap(0.47e-6));
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('0.33 µF は 0.29 前後、0.68 µF は 0.32 前後で不合格', () => {
    const e33 = errorOf(0.33e-6);
    const e68 = errorOf(0.68e-6);
    expect(e33).toBeGreaterThan(0.27);
    expect(e33).toBeLessThan(0.31);
    expect(e68).toBeGreaterThan(0.3);
    expect(e68).toBeLessThan(0.34);
  });

  it('生の波形は 3 万ステップ', () => {
    expect(getReferenceWave(stage)?.times.length).toBe(30001);
  });
});
