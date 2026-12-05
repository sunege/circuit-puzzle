import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { getStage } from '../stages';
import type { StageDef } from '../stages/types';
import { LAB_STAGE } from '../stages/lab';
import { trayTypes } from './placement';
import { defaultFamilyMember, defaultPlaceKey, groupCountText, groupReason, initialBuyKey, initialTrayType, sellableCount, tabCountText, trayGroups, trayTypeReason } from './trayModel';

const stage4 = getStage(4);
const stage10 = getStage(10);

/** 手持ちを keys にした save(個数は見ない)。全開放で、どの値も在庫にある。 */
function withInventory(inventory: Record<string, number>): SaveData {
  return { ...createInitialSave(), hand: Object.keys(inventory).filter((k) => inventory[k] > 0), debugUnlockAll: true };
}

describe('initialTrayType', () => {
  it('手持ちから置ける品物がある最初の種類を開く', () => {
    // 面 10 のタブは コンデンサ・ダイオード の順(PART_TYPES の順)
    expect(initialTrayType(withInventory({ diode: 2 }), stage10, EMPTY_BOARD)).toBe('diode');
    expect(initialTrayType(withInventory({ diode: 2, 'capacitor:0.0001': 1 }), stage10, EMPTY_BOARD)).toBe('capacitor');
  });

  it('置ける品物がなければ先頭の種類', () => {
    expect(initialTrayType(withInventory({}), stage10, EMPTY_BOARD)).toBe('capacitor');
  });
});

describe('trayTypeReason / tabCountText', () => {
  it('上限に達したら stageLimit、手持ちが尽きたら inventory', () => {
    const save = withInventory({ 'resistor:1000': 5 });
    let board = EMPTY_BOARD;
    expect(trayTypeReason(save, stage4, board, 'resistor')).toBe('ok');
    expect(tabCountText(stage4, board, 'resistor')).toBe('0/4');
    for (let i = 0; i < 4; i++) board = addPart(board, { type: 'resistor', x: 2, y: 2 + 2 * i, value: 1000 });
    expect(trayTypeReason(save, stage4, board, 'resistor')).toBe('stageLimit');
    expect(tabCountText(stage4, board, 'resistor')).toBe('4/4');
    expect(trayTypeReason(withInventory({}), stage4, EMPTY_BOARD, 'resistor')).toBe('inventory');
  });
});

describe('自由な面(T50)', () => {
  const free: StageDef = { ...getStage(2) };
  delete free.limits;

  it('タブの右肩は盤上の数だけ', () => {
    let board = EMPTY_BOARD;
    expect(tabCountText(free, board, 'resistor')).toBe('0 個');
    for (let i = 0; i < 2; i++) board = addPart(board, { type: 'resistor', x: 2, y: 2 + 2 * i, value: 1000 });
    expect(tabCountText(free, board, 'resistor')).toBe('2 個');
  });

  it('手持ちに出ていれば、何本置いても ok。手持ちが空なら inventory(上限にはならない)', () => {
    const save = withInventory({ 'resistor:1000': 1 });
    expect(trayTypeReason(save, free, EMPTY_BOARD, 'resistor')).toBe('ok');
    const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 2, value: 1000 });
    expect(trayTypeReason(save, free, board, 'resistor')).toBe('ok');
    expect(trayTypeReason(withInventory({}), free, board, 'resistor')).toBe('inventory');
    expect(initialTrayType(withInventory({ diode: 1 }), free, EMPTY_BOARD)).toBe('diode');
  });
});

describe('sellableCount(T241 で消える)', () => {
  it('手持ちに出ていて盤に置いていなければ 1、置いていれば 0', () => {
    const save = withInventory({ 'resistor:1000': 3 });
    const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 2, value: 1000 });
    expect(sellableCount(save, EMPTY_BOARD, 'resistor:1000')).toBe(1);
    expect(sellableCount(save, board, 'resistor:1000')).toBe(0);
    expect(sellableCount(save, EMPTY_BOARD, 'resistor:3000')).toBe(0);
  });
});

describe('initialBuyKey', () => {
  it('既定の値がこの面で使えればそれ。値のない種類は種類だけ', () => {
    expect(initialBuyKey(stage4, 'resistor')).toBe('resistor:1000');
    expect(initialBuyKey(stage10, 'diode')).toBe('diode');
  });

  it('既定の値が使えなければ、使える最初の値', () => {
    const stage = { ...stage4, allowedValues: { resistor: [4700, 2200] } };
    expect(initialBuyKey(stage, 'resistor')).toBe('resistor:2200');
  });
});

describe('defaultPlaceKey(T82)', () => {
  const save = withInventory({ 'resistor:1000': 1, 'resistor:2000': 1, 'resistor:20000': 2 });

  it('最後に使った値が置ければそれ', () => {
    expect(defaultPlaceKey(save, stage4, EMPTY_BOARD, 'resistor', 'resistor:2000')).toBe('resistor:2000');
  });

  it('最後に使った値が手持ちになければ、置ける最小の値', () => {
    expect(defaultPlaceKey(save, stage4, EMPTY_BOARD, 'resistor')).toBe('resistor:1000');
  });

  it('別の種類の値は最後に使った値にしない', () => {
    expect(defaultPlaceKey(save, stage4, EMPTY_BOARD, 'resistor', 'capacitor:0.0001')).toBe('resistor:1000');
  });

  it('どれも置けなければ null', () => {
    expect(defaultPlaceKey(withInventory({}), stage4, EMPTY_BOARD, 'resistor')).toBeNull();
  });

  it('allowedValues の外は選ばない', () => {
    const only: StageDef = { ...stage4, allowedValues: { resistor: [20000] } };
    expect(defaultPlaceKey(save, only, EMPTY_BOARD, 'resistor')).toBe('resistor:20000');
    expect(defaultPlaceKey(save, only, EMPTY_BOARD, 'resistor', 'resistor:1000')).toBe('resistor:20000');
  });

  it('値のない種類はその 1 つ', () => {
    expect(defaultPlaceKey(withInventory({ diode: 2 }), stage10, EMPTY_BOARD, 'diode')).toBe('diode');
  });
});

describe('部品のまとまり(T120)', () => {
  const stage23 = getStage(23);
  const both = { ...stage23, limits: { npn: 1, pnp: 1, nmos: 1, resistor: 2 } };

  it('NPN だけの面(面 29 = id 23)はボタンが 1 つで、置くのは NPN', () => {
    const save = withInventory({ npn: 1, 'resistor:1000': 2 });
    const groups = trayGroups(trayTypes(stage23, save));
    expect(groups.map((g) => g.id)).toEqual(['resistor', 'transistor']);
    expect(groups[1].members).toEqual(['npn']);
    expect(defaultFamilyMember(save, stage23, EMPTY_BOARD, 'transistor')).toBe('npn');
  });

  it('実験室では 4 種類が 1 つのボタンにまとまる', () => {
    const save: SaveData = createInitialSave();
    const groups = trayGroups(trayTypes(LAB_STAGE, save));
    const tr = groups.filter((g) => g.family === 'transistor');
    expect(tr).toHaveLength(1);
    expect(tr[0].members).toEqual(['npn', 'pnp', 'nmos', 'pmos']);
    expect(groups.some((g) => g.id === 'npn' || g.id === 'pmos')).toBe(false);
  });

  it('defaultFamilyMember: 最後に使った種類が置ければそれ、なければ並びで最初の置ける種類、どれもなければ null', () => {
    const save = withInventory({ npn: 1, pnp: 1, nmos: 1 });
    expect(defaultFamilyMember(save, both, EMPTY_BOARD, 'transistor', 'pnp')).toBe('pnp');
    expect(defaultFamilyMember(save, both, EMPTY_BOARD, 'transistor')).toBe('npn');
    const placedPnp = addPart(EMPTY_BOARD, { type: 'pnp', x: 3, y: 4 });
    expect(defaultFamilyMember(save, both, placedPnp, 'transistor', 'pnp')).toBe('npn');
    expect(defaultFamilyMember(withInventory({ nmos: 1 }), both, EMPTY_BOARD, 'transistor', 'pmos')).toBe('nmos');
    expect(defaultFamilyMember(withInventory({}), both, EMPTY_BOARD, 'transistor')).toBeNull();
  });

  it('右肩の数は仲間の合計、理由は仲間のどれも置けないときだけ', () => {
    const save = withInventory({ npn: 1, pnp: 1 });
    const board = addPart(EMPTY_BOARD, { type: 'npn', x: 3, y: 4 });
    const members = ['npn', 'pnp', 'nmos'] as const;
    expect(groupCountText(both, board, members)).toBe('1/3');
    expect(groupReason(save, both, board, members)).toBe('ok');
    expect(groupReason(withInventory({ npn: 1 }), both, board, members)).toBe('stageLimit');
  });
});

describe('trayGroups の単元の面(T176)', () => {
  it('単元の面 899 は XOR と AND が別のボタン、separate なしは 1 つにまとめる', async () => {
    const { getLessonStage } = await import('../learn/stages');
    const { trayTypes } = await import('./placement');
    const { createInitialSave } = await import('../game/progress');
    const stage = getLessonStage(899);
    const types = trayTypes(stage, createInitialSave());
    const sep = trayGroups(types, true);
    expect(sep.map((g) => g.members.length)).toEqual(types.map(() => 1));
    expect(sep.some((g) => g.members[0] === 'gateXor')).toBe(true);
    expect(sep.some((g) => g.members[0] === 'gateAnd')).toBe(true);
    expect(trayGroups(types).length).toBeLessThan(sep.length);
  });
});
