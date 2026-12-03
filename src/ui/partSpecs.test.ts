import { describe, expect, it } from 'vitest';
import { CATALOG, PART_TYPES } from '../board/catalog';
import { BURN_LIMITS } from '../stages/burn';
import { DIODE_VF, LED_VF, MOS_GM, MOS_VTH, NPN_BETA } from '../sim/stamps';
import { ohmsText, PART_SPECS } from './partSpecs';

const value = (type: keyof typeof PART_SPECS, label: string): string | undefined =>
  PART_SPECS[type]?.rows.find((r) => r.label.includes(label))?.value;

describe('PART_SPECS', () => {
  it('数値の文字が定数と一致する', () => {
    expect(value('diode', '順方向電圧')).toBe(`${DIODE_VF} V`);
    expect(value('led', '順方向電圧')).toBe(`${LED_VF} V`);
    expect(value('npn', '最大コレクタ電流')).toBe(`${BURN_LIMITS.collectorA * 1000} mA`);
    expect(value('npn', '最大コレクタ電流')).toBe('500 mA');
    expect(value('nmos', '最大ドレイン電流')).toBe('1 A');
    expect(value('resistor', '定格電力')).toBe('1 W');
    expect(value('switch', '閉じた')).toBe('1 mΩ');
    expect(value('switch', '開いた')).toBe('1 GΩ');
    expect(value('battery', '内部抵抗')).toBe('0.1 Ω');
    expect(value('opamp', '増幅率')).toBe('100000 倍');
    expect(ohmsText(10)).toBe('10 Ω');
  });

  it('特性のグラフの点がモデルの式どおり', () => {
    const at = (pts: [number, number][], x: number): number | undefined => pts.find((p) => Math.abs(p[0] - x) < 1e-9)?.[1];
    const diode = PART_SPECS.diode?.curve?.lines[0]?.points ?? [];
    expect(at(diode, 1.2)).toBeCloseTo(((1.2 - DIODE_VF) / 10) * 1000);
    const npn = PART_SPECS.npn?.curve?.lines.find((l) => l.label === 'IB 0.2 mA')?.points ?? [];
    expect(npn[npn.length - 1]?.[1]).toBeCloseTo(NPN_BETA * 0.2);
    const fet = PART_SPECS.nmos?.curve?.lines[0]?.points ?? [];
    expect(at(fet, 3)).toBeUndefined();
    const [a, b] = [fet[1], fet[2]] as [[number, number], [number, number]];
    const slope = (b[1] - a[1]) / (b[0] - a[0]);
    expect(slope).toBeCloseTo(MOS_GM);
    expect(a[0]).toBeCloseTo(MOS_VTH);
    expect(a[1] + slope * (3 - a[0])).toBeCloseTo(1);
    expect(PART_SPECS.nmos?.curve?.limit?.y).toBe(BURN_LIMITS.fetA);
  });

  it('置ける種類と信号源・電流計のすべてにある', () => {
    for (const t of PART_TYPES) {
      if (CATALOG[t].placeable || t === 'acSource' || t === 'ammeter' || t === 'speaker') expect(PART_SPECS[t], t).toBeDefined();
    }
  });
});
