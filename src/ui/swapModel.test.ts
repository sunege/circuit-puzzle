import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { NO_STARS, createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { getStage } from '../stages';
import { canSwapFamily, familySwapTypes, ownedDecadeGroups, ownedSwapKeys, swapChipInfo, swapChoice } from './swapModel';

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

describe('ownedSwapKeys', () => {
  const save = cleared(
    { ...createInitialSave(), coins: 20, inventory: { 'resistor:1000': 2, 'resistor:2000': 1, 'resistor:10000': 1, 'resistor:3300': 1 } },
    1,
    2,
    3,
  );
  let board = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
  board = addPart(board, { type: 'resistor', x: 1, y: 4, value: 2000 });
  const stage = { limits: undefined, allowedValues: { resistor: [1000, 2000, 10000] } };

  it('今の値と余りのある値だけを、値の順に(今の値は 1 回)', () => {
    expect(ownedSwapKeys(save, stage, board, board.parts[0])).toEqual(['resistor:1000', 'resistor:10000']);
  });

  it('allowedValues の外の値は入らない', () => {
    expect(ownedSwapKeys(save, stage, board, board.parts[0])).not.toContain('resistor:3300');
  });
});

describe('まとまりの種類の交換(T120)', () => {
  const stage = { ...getStage(23), limits: { npn: 1, pnp: 1, resistor: 2 } };
  const board = addPart(EMPTY_BOARD, { type: 'npn', x: 3, y: 4 });
  const part = board.parts[0];
  const unlocked: SaveData = { ...createInitialSave(), coins: 500, debugUnlockAll: true, inventory: { npn: 1 } };

  it('手持ちに PNP があれば spare、なく買えれば buy、limits にない種類は blocked', () => {
    expect(swapChoice(unlocked, stage, board, part, 'npn')).toEqual({ kind: 'current' });
    expect(swapChoice({ ...unlocked, inventory: { npn: 1, pnp: 2 } }, stage, board, part, 'pnp')).toEqual({ kind: 'spare', left: 2 });
    expect(swapChoice(unlocked, stage, board, part, 'pnp').kind).toBe('buy');
    expect(swapChoice(unlocked, stage, board, part, 'nmos').kind).toBe('blocked');
    expect(swapChoice(unlocked, stage, board, part, 'resistor:1000').kind).toBe('blocked');
  });

  it('替える先の種類が面の上限に達していれば blocked', () => {
    const two = addPart(board, { type: 'pnp', x: 8, y: 4 });
    expect(swapChoice({ ...unlocked, inventory: { npn: 1, pnp: 2 } }, stage, two, part, 'pnp').kind).toBe('blocked');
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
