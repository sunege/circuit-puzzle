import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { NO_STARS, createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { getStage } from '../stages';
import { swapChipInfo, swapChoice } from './swapModel';

const stage4 = getStage(4);
const cleared = (save: SaveData, ...ids: number[]): SaveData => ({
  ...save,
  stages: Object.fromEntries(ids.map((id) => [id, { cleared: true, stars: NO_STARS }])),
});

describe('swapChoice', () => {
  const base = cleared({ ...createInitialSave(), coins: 20, inventory: { 'resistor:1000': 1, 'resistor:1800': 2 } }, 1, 2, 3);
  const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
  const part = board.parts[0];

  it('今の値は current、余りのある値は spare(盤上の分を引く)', () => {
    expect(swapChoice(base, stage4, board, part, 'resistor:1000')).toEqual({ kind: 'current' });
    expect(swapChoice(base, stage4, board, part, 'resistor:1800')).toEqual({ kind: 'spare', left: 2 });
    const two = addPart(board, { type: 'resistor', x: 1, y: 4, value: 1800 });
    expect(swapChoice(base, stage4, two, part, 'resistor:1800')).toEqual({ kind: 'spare', left: 1 });
  });

  it('持っていない値は値段、コインが足りなければ押せない', () => {
    expect(swapChoice(base, stage4, board, part, 'resistor:3300')).toEqual({ kind: 'buy', price: 5 });
    const poor = { ...base, coins: 4 };
    const c = swapChoice(poor, stage4, board, part, 'resistor:3300');
    expect(c.kind).toBe('blocked');
    expect(swapChipInfo(c).disabled).toBe(true);
  });

  it('まだ買えない種類・allowedValues にない値は押せない', () => {
    const fresh = { ...base, stages: {} };
    expect(swapChoice(fresh, stage4, board, part, 'resistor:3300').kind).toBe('blocked');
    const b3 = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1800 });
    expect(swapChoice(base, getStage(3), b3, b3.parts[0], 'resistor:1000')).toEqual({
      kind: 'blocked',
      short: '使えません',
      title: 'この面では使えません',
    });
    expect(swapChoice(base, stage4, board, part, 'capacitor:0.0001').kind).toBe('blocked');
  });
});

describe('swapChipInfo', () => {
  it('状態ごとの文字', () => {
    expect(swapChipInfo({ kind: 'current' })).toMatchObject({ sub: 'いま', current: true });
    expect(swapChipInfo({ kind: 'spare', left: 2 })).toMatchObject({ sub: '×2', emphasis: true });
    expect(swapChipInfo({ kind: 'buy', price: 5 })).toMatchObject({ sub: '5 コイン' });
    expect(swapChipInfo({ kind: 'buy', price: 5 }).disabled).toBeUndefined();
  });
});
