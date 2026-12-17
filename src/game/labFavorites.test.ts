import { describe, expect, it } from 'vitest';
import { formatValue, parseItemKey } from '../board/items';
import { LAB_STAGE } from '../stages/lab';
import { EMPTY_BOARD, addPart } from '../board/model';
import { defaultPlaceKey } from '../ui/trayModel';
import { favoriteSwapKeys, ownedDecadeGroups } from '../ui/swapModel';
import { favoriteItems } from '../ui/trayItems';
import { createInitialSave, toggleFavorite } from './progress';
import { parseSave } from './save';
import { LAB_DEFAULT_FAVORITES } from './stock';

const labels = (type: string): string[] =>
  LAB_DEFAULT_FAVORITES.map((k) => parseItemKey(k)!)
    .filter((i) => i.type === type)
    .map((i) => formatValue(i.type, i.value));

describe('実験室の ★ の初期値', () => {
  it('抵抗は各桁 1・2・3・4.7、一番上の桁は 1 MΩ だけ', () => {
    expect(labels('resistor')).toEqual([
      '10 Ω', '20 Ω', '30 Ω', '47 Ω',
      '100 Ω', '200 Ω', '300 Ω', '470 Ω',
      '1 kΩ', '2 kΩ', '3 kΩ', '4.7 kΩ',
      '10 kΩ', '20 kΩ', '30 kΩ', '47 kΩ',
      '100 kΩ', '200 kΩ', '300 kΩ', '470 kΩ',
      '1 MΩ',
    ]);
  });

  it('コンデンサとコイルは各桁 1・2.2・4.7・6.8、一番上の桁は 1 だけ', () => {
    const c = labels('capacitor');
    expect(c).toHaveLength(6 * 4 + 1);
    expect(c.slice(0, 4)).toEqual(['1 nF', '2.2 nF', '4.7 nF', '6.8 nF']);
    expect(c.at(-1)).toBe('1 mF'); // 1000 µF
    const l = labels('inductor');
    expect(l).toHaveLength(4 * 4 + 1);
    expect(l.slice(0, 4)).toEqual(['1 mH', '2.2 mH', '4.7 mH', '6.8 mH']);
    expect(l.at(-1)).toBe('10 H');
  });

  it('実験室の ★ はパズルの ★ と別で、実験室で外してもパズルは変わらない', () => {
    const save = createInitialSave();
    expect(save.favorites).not.toContain('resistor:10');
    expect(favoriteItems(save, LAB_STAGE, 'resistor')).toHaveLength(21);
    const off = toggleFavorite(save, 'resistor:1000', true);
    expect(off.labFavorites).not.toContain('resistor:1000');
    expect(off.favorites).toContain('resistor:1000');
  });

  it('実験室の ★ がないセーブは今の ★ に初期値を足し、あるセーブは外したままにする', () => {
    const { labFavorites: _lab, ...old } = { ...createInitialSave(), favorites: ['resistor:1800'] };
    const loaded = parseSave(old)!;
    expect(loaded.labFavorites).toEqual(['resistor:1800', ...LAB_DEFAULT_FAVORITES]);
    expect(loaded.favorites).toEqual(['resistor:1800']);
    const off = toggleFavorite(loaded, 'resistor:10', true);
    expect(parseSave(JSON.parse(JSON.stringify(off)))!.labFavorites).toEqual(off.labFavorites);
  });

  it('トレイから置く値は、★ の一番小さい値ではなく既定の値', () => {
    const save = createInitialSave();
    expect(defaultPlaceKey(save, LAB_STAGE, EMPTY_BOARD, 'resistor')).toBe('resistor:1000');
    expect(defaultPlaceKey(save, LAB_STAGE, EMPTY_BOARD, 'capacitor')).toBe('capacitor:0.00001');
    expect(defaultPlaceKey(save, LAB_STAGE, EMPTY_BOARD, 'inductor')).toBe('inductor:0.1');
  });

  it('交換の ★ のタブにも 1 nF から並ぶ', () => {
    const board = addPart(EMPTY_BOARD, { type: 'capacitor', value: 1e-5, x: 3, y: 3 });
    const keys = favoriteSwapKeys(createInitialSave(), LAB_STAGE, board, board.parts[0]);
    expect(keys).toHaveLength(25);
    expect(keys[0]).toBe('capacitor:1e-9');
  });

  it('1 nF などは実験室の桁のタブに分かれる', () => {
    const groups = ownedDecadeGroups('capacitor', favoriteItems(createInitialSave(), LAB_STAGE, 'capacitor'), true);
    expect(groups.map((g) => g.label)).toEqual(['1 nF台', '10 nF台', '0.1 µF台', '1 µF台', '10 µF台', '100 µF台', '1000 µF']);
  });
});
