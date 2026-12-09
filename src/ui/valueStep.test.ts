import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { createInitialSave } from '../game/progress';
import { getStage } from '../stages';
import { legacyLimitStage } from '../stages/kitFixture';
import { LAB_STAGE } from '../stages/lab';
import { stepValueKey } from './valueStep';

const boardWith = (value: number) => {
  const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value });
  return { board: b, part: b.parts[0] };
};

describe('stepValueKey', () => {
  const lab = LAB_STAGE;
  const save = createInitialSave();
  it('実験室: 1 kΩ の隣は 910 Ω と 1.1 kΩ', () => {
    const { board, part } = boardWith(1000);
    expect(stepValueKey(save, lab, board, part, -1)).toBe('resistor:910');
    expect(stepValueKey(save, lab, board, part, 1)).toBe('resistor:1100');
  });
  it('端では null', () => {
    const { board, part } = boardWith(1000);
    const stage = { ...LAB_STAGE, allowedValues: { resistor: [1000, 2000] } };
    expect(stepValueKey(save, stage, board, part, -1)).toBeNull();
    expect(stepValueKey(save, stage, board, part, 1)).toBe('resistor:2000');
  });
  it('値が決まっている面(id 3)では両方 null', () => {
    const { board, part } = boardWith(1800);
    expect(stepValueKey(save, legacyLimitStage(getStage(3)), board, part, -1)).toBeNull();
    expect(stepValueKey(save, legacyLimitStage(getStage(3)), board, part, 1)).toBeNull();
  });
  it('今の値が並びにないときは、その向きで一番近い値へ', () => {
    const { board, part } = boardWith(1500);
    const stage = { ...LAB_STAGE, allowedValues: { resistor: [1000, 2000, 5000] } };
    expect(stepValueKey(save, stage, board, part, -1)).toBe('resistor:1000');
    expect(stepValueKey(save, stage, board, part, 1)).toBe('resistor:2000');
  });
});
