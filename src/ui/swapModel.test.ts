import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { NO_STARS, createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { getStage } from '../stages';
import { canSwapFamily, familySwapTypes, ownedDecadeGroups, handSwapKeys, swapChipInfo, swapChoice, swapTidyChipInfo, canStow } from './swapModel';

const stage4 = getStage(4);
const cleared = (save: SaveData, ...ids: number[]): SaveData => ({
  ...save,
  stages: Object.fromEntries(ids.map((id) => [id, { cleared: true, stars: NO_STARS }])),
});

describe('swapChoice', () => {
  const base = cleared({ ...createInitialSave(), hand: ['resistor:1000', 'resistor:1800'] }, 1, 2, 3);
  const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
  const part = board.parts[0];

  it('今の値は current、手持ちにある値は hand(盤に何本置いていても hand)', () => {
    expect(swapChoice(base, stage4, board, part, 'resistor:1000')).toEqual({ kind: 'current' });
    expect(swapChoice(base, stage4, board, part, 'resistor:1800')).toEqual({ kind: 'hand' });
    const two = addPart(board, { type: 'resistor', x: 1, y: 4, value: 1800 });
    expect(swapChoice(base, stage4, two, part, 'resistor:1800')).toEqual({ kind: 'hand' });
  });

  it('手持ちにない在庫の値は stock(「在庫から選ぶ」で選ぶと手持ちにも出して交換する)。コインは見ない', () => {
    expect(swapChoice(base, stage4, board, part, 'resistor:3300')).toEqual({ kind: 'stock' });
    expect(swapChoice({ ...base, coins: 0 }, stage4, board, part, 'resistor:3300')).toEqual({ kind: 'stock' });
  });

  it('在庫にない値・allowedValues にない値は押せない', () => {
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
    expect(swapChipInfo({ kind: 'hand' })).toMatchObject({ sub: '' });
    expect(swapChipInfo({ kind: 'hand' }).emphasis).toBeUndefined();
    expect(swapChipInfo({ kind: 'stock' })).toMatchObject({ sub: '' });
    expect(swapChipInfo({ kind: 'stock' }).disabled).toBeUndefined();
  });
});

describe('手持ちを整える', () => {
  it('手持ちの値だけ「しまう」の札が出てしまえる。今の値・在庫だけの値はしまえない', () => {
    expect(swapTidyChipInfo({ kind: 'hand' })).toMatchObject({ sub: 'しまう' });
    expect(swapTidyChipInfo({ kind: 'current' })).toMatchObject({ sub: 'いま' });
    expect(canStow({ kind: 'hand' })).toBe(true);
    expect(canStow({ kind: 'current' })).toBe(false);
    expect(canStow({ kind: 'stock' })).toBe(false);
  });
});

describe('handSwapKeys', () => {
  const save = cleared(
    { ...createInitialSave(), hand: ['resistor:1000', 'resistor:2000', 'resistor:10000', 'resistor:3300'] },
    1,
    2,
    3,
  );
  let board = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
  board = addPart(board, { type: 'resistor', x: 1, y: 4, value: 2000 });
  const stage = { limits: undefined, allowedValues: { resistor: [1000, 2000, 10000] } };

  it('今の値と手持ちの値を、値の順に(今の値は 1 回。盤に置いた分は引かない)', () => {
    expect(handSwapKeys(save, stage, board, board.parts[0])).toEqual(['resistor:1000', 'resistor:2000', 'resistor:10000']);
  });

  it('allowedValues の外の値は入らない', () => {
    expect(handSwapKeys(save, stage, board, board.parts[0])).not.toContain('resistor:3300');
  });
});

describe('まとまりの種類の交換(T120)', () => {
  const stage = { ...getStage(23), limits: { npn: 1, pnp: 1, resistor: 2 } };
  const board = addPart(EMPTY_BOARD, { type: 'npn', x: 3, y: 4 });
  const part = board.parts[0];
  const unlocked: SaveData = { ...createInitialSave(), coins: 500, debugUnlockAll: true, hand: ['npn'] };

  it('手持ちに PNP があれば hand、なく在庫にあれば stock、limits にない種類は blocked', () => {
    expect(swapChoice(unlocked, stage, board, part, 'npn')).toEqual({ kind: 'current' });
    expect(swapChoice({ ...unlocked, hand: ['npn', 'pnp'] }, stage, board, part, 'pnp')).toEqual({ kind: 'hand' });
    expect(swapChoice(unlocked, stage, board, part, 'pnp').kind).toBe('stock');
    expect(swapChoice(unlocked, stage, board, part, 'nmos').kind).toBe('blocked');
    expect(swapChoice(unlocked, stage, board, part, 'resistor:1000').kind).toBe('blocked');
  });

  it('替える先の種類が面の上限に達していれば blocked', () => {
    const two = addPart(board, { type: 'pnp', x: 8, y: 4 });
    expect(swapChoice({ ...unlocked, hand: ['npn', 'pnp'] }, stage, two, part, 'pnp').kind).toBe('blocked');
  });

  it('familySwapTypes / canSwapFamily: その面で使える仲間だけ。NPN だけの面は選べない', () => {
    expect(familySwapTypes(unlocked, stage, part)).toEqual(['npn', 'pnp']);
    expect(canSwapFamily(unlocked, stage, part)).toBe(true);
    expect(familySwapTypes(unlocked, getStage(23), part)).toEqual(['npn']);
    expect(canSwapFamily(unlocked, getStage(23), part)).toBe(false);
    const r = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 }).parts[0];
    expect(familySwapTypes(unlocked, stage, r)).toEqual([]);
  });
});

describe('lessonSwapKeys(T176)', () => {
  it('単元の面 806 の抵抗は allowedValues の値だけ(小さい順)', async () => {
    const { getLessonStage } = await import('../learn/stages');
    const { lessonSwapKeys } = await import('./swapModel');
    const stage = getLessonStage(806);
    const allowed = stage.allowedValues?.resistor ?? [];
    expect(allowed.length).toBeGreaterThan(0);
    const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: allowed[0] });
    const keys = lessonSwapKeys(createInitialSave(), stage, board.parts[0]);
    expect(keys).toEqual([...allowed].sort((a, b) => a - b).map((v) => `resistor:${v}`));
  });
});

describe('ownedDecadeGroups(T207)', () => {
  it('100 Ω・1 kΩ・2.2 kΩ・47 kΩ は 3 つの桁に分かれる', () => {
    const groups = ownedDecadeGroups('resistor', ['resistor:100', 'resistor:1000', 'resistor:2200', 'resistor:47000']);
    expect(groups.map((g) => g.label)).toEqual(['100 Ω台', '1 kΩ台', '10 kΩ台']);
    expect(groups.map((g) => g.keys)).toEqual([['resistor:100'], ['resistor:1000', 'resistor:2200'], ['resistor:47000']]);
  });

  it('1 つの桁だけなら 1 グループ', () => {
    expect(ownedDecadeGroups('resistor', ['resistor:1000', 'resistor:2200'])).toHaveLength(1);
  });
});
