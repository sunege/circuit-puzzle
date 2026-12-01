import { describe, expect, it } from 'vitest';
import { CATALOG, FAMILY_MEMBER_LABELS, PART_FAMILIES, PART_FAMILY_LABELS, familyOf } from './catalog';
import type { PartFamily } from './catalog';

const pointSet = (pts: readonly { dx: number; dy: number }[]): string[] => pts.map((p) => `${p.dx},${p.dy}`).sort();

describe('部品のまとまり(T120)', () => {
  const families = Object.keys(PART_FAMILIES) as PartFamily[];

  it('同じまとまりの種類は、本体の形が同じ(ゲート以外は端子の位置も同じ)', () => {
    for (const f of families) {
      const [first, ...rest] = PART_FAMILIES[f];
      for (const t of rest) {
        // ゲートは NOT だけ端子の数が違う(本体は同じ)
        if (f !== 'gate') expect(pointSet(CATALOG[t].terminals), `${f}: ${t}`).toEqual(pointSet(CATALOG[first].terminals));
        expect(pointSet(CATALOG[t].body), `${f}: ${t}`).toEqual(pointSet(CATALOG[first].body));
      }
    }
  });

  it('familyOf・名前', () => {
    expect(familyOf('pnp')).toBe('transistor');
    expect(familyOf('resistor')).toBeNull();
    expect(PART_FAMILY_LABELS.transistor).toBe('トランジスタ');
    for (const f of families) for (const t of PART_FAMILIES[f]) {
      expect(familyOf(t)).toBe(f);
      expect(FAMILY_MEMBER_LABELS[t]).toBeTruthy();
      expect(CATALOG[t].placeable).toBe(true);
    }
  });
});
