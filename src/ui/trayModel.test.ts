import { describe, expect, it } from 'vitest';
import { PART_TYPES } from '../board/catalog';
import { LAB_TRAY_ORDER } from '../board/labTrayOrder';
import { EMPTY_BOARD, addPart } from '../board/model';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { getStage } from '../stages';
import { legacyLimitStage, withoutKit } from '../stages/kitFixture';
import type { StageDef } from '../stages/types';
import { LAB_STAGE } from '../stages/lab';
import { trayTypes } from './placement';
import { defaultFamilyMember, defaultPlaceKey, groupCountText, groupReason, initialTrayType, tabCountText, trayGroups, trayTypeReason } from './trayModel';

const stage4 = legacyLimitStage(getStage(4));
const stage10 = legacyLimitStage(getStage(10));

/** ★ を keys にした save(個数は見ない)。全開放で、どの値も在庫にある。 */
function withInventory(inventory: Record<string, number>): SaveData {
  return { ...createInitialSave(), favorites: Object.keys(inventory).filter((k) => inventory[k] > 0), debugUnlockAll: true };
}

describe('trayTypeReason(在庫)', () => {
  it('在庫に値があれば、★ がなくても ok。在庫にも allowedValues にもなければ inventory', () => {
    const save = { ...createInitialSave(), favorites: [] };
    expect(trayTypeReason(save, stage4, EMPTY_BOARD, 'resistor')).toBe('ok');
    expect(trayTypeReason(save, legacyLimitStage(getStage(3)), EMPTY_BOARD, 'resistor')).toBe('inventory');
    expect(trayTypeReason(save, stage10, EMPTY_BOARD, 'diode')).toBe('inventory');
  });
});

describe('initialTrayType', () => {
  it('手持ちから置ける品物がある最初の種類を開く', () => {
    // 面 10 のタブは コンデンサ・ダイオード の順(PART_TYPES の順)
    expect(initialTrayType({ ...createInitialSave(), debutsGranted: [79] }, stage10, EMPTY_BOARD)).toBe('diode'); // 在庫にあるのはダイオードだけ
    expect(initialTrayType(withInventory({}), stage10, EMPTY_BOARD)).toBe('capacitor');
  });

  it('置ける品物がなければ先頭の種類', () => {
    expect(initialTrayType(withInventory({}), stage10, EMPTY_BOARD)).toBe('capacitor');
  });
});

describe('trayTypeReason / tabCountText', () => {
  it('上限に達したら stageLimit', () => {
    const save = withInventory({ 'resistor:1000': 5 });
    let board = EMPTY_BOARD;
    expect(trayTypeReason(save, stage4, board, 'resistor')).toBe('ok');
    expect(tabCountText(stage4, board, 'resistor')).toBe('0/4');
    for (let i = 0; i < 4; i++) board = addPart(board, { type: 'resistor', x: 2, y: 2 + 2 * i, value: 1000 });
    expect(trayTypeReason(save, stage4, board, 'resistor')).toBe('stageLimit');
    expect(tabCountText(stage4, board, 'resistor')).toBe('4/4');
  });
});

describe('自由な面(T50)', () => {
  const free: StageDef = withoutKit(getStage(2));

  it('タブの右肩は盤上の数だけ', () => {
    let board = EMPTY_BOARD;
    expect(tabCountText(free, board, 'resistor')).toBe('0 個');
    for (let i = 0; i < 2; i++) board = addPart(board, { type: 'resistor', x: 2, y: 2 + 2 * i, value: 1000 });
    expect(tabCountText(free, board, 'resistor')).toBe('2 個');
  });

  it('在庫にあれば何本置いても ok。在庫になければ inventory(上限にはならない)', () => {
    const save = withInventory({ 'resistor:1000': 1 });
    expect(trayTypeReason(save, free, EMPTY_BOARD, 'resistor')).toBe('ok');
    const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 2, value: 1000 });
    expect(trayTypeReason(save, free, board, 'resistor')).toBe('ok');
    expect(trayTypeReason(createInitialSave(), free, board, 'diode')).toBe('inventory');
    expect(initialTrayType({ ...createInitialSave(), debutsGranted: [79] }, { ...free, limits: { diode: 1 } }, EMPTY_BOARD)).toBe('diode');
  });
});

describe('defaultPlaceKey(T82・T252)', () => {
  const save = withInventory({ 'resistor:2000': 1, 'resistor:20000': 2 }); // ★ は 2 kΩ・20 kΩ。全開放で在庫は全部

  it('最後に使った値が置ければそれ', () => {
    expect(defaultPlaceKey(save, stage4, EMPTY_BOARD, 'resistor', 'resistor:1000')).toBe('resistor:1000');
  });

  it('最後に使った値がなければ ★ の最小の値', () => {
    expect(defaultPlaceKey(save, stage4, EMPTY_BOARD, 'resistor')).toBe('resistor:2000');
  });

  it('別の種類の値は最後に使った値にしない', () => {
    expect(defaultPlaceKey(save, stage4, EMPTY_BOARD, 'resistor', 'capacitor:0.0001')).toBe('resistor:2000');
  });

  it('★ がなければ種類の既定の値、それも並ばなければ置ける最初の値', () => {
    const none = withInventory({});
    expect(defaultPlaceKey(none, stage4, EMPTY_BOARD, 'resistor')).toBe('resistor:1000'); // 抵抗の既定の値
    expect(defaultPlaceKey(createInitialSave(), stage10, EMPTY_BOARD, 'diode')).toBeNull(); // 在庫になければ null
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
  const stage23 = legacyLimitStage(getStage(23));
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
    expect(defaultFamilyMember(save, both, EMPTY_BOARD, 'transistor', 'pmos')).toBe('npn'); // pmos はこの面の仲間ではない
    expect(defaultFamilyMember(createInitialSave(), both, EMPTY_BOARD, 'transistor')).toBeNull(); // 在庫にトランジスタがない
  });

  it('右肩の数は仲間の合計、理由は仲間のどれも置けないときだけ', () => {
    const save = withInventory({ npn: 1, pnp: 1 });
    const board = addPart(EMPTY_BOARD, { type: 'npn', x: 3, y: 4 });
    const members = ['npn', 'pnp', 'nmos'] as const;
    expect(groupCountText(both, board, members)).toBe('1/3');
    expect(groupReason(save, both, board, members)).toBe('ok');
    expect(groupReason(createInitialSave(), both, board, members)).toBe('stageLimit');
  });
});

describe('実験室のトレイの並び', () => {
  it('PART_TYPES と同じ種類を 1 回ずつ持つ', () => {
    expect([...LAB_TRAY_ORDER].sort()).toEqual([...PART_TYPES].sort());
  });

  it('まとまりごとに並ぶ(電源が先頭、入出力・測定が末尾)', () => {
    const ids = trayGroups(trayTypes(LAB_STAGE)).map((g) => g.id);
    expect(ids).toEqual([
      'battery', 'acSource',
      'resistor', 'capacitor', 'inductor', 'pot', 'varcap', 'transformer',
      'switch', 'spdt',
      'diode', 'led', 'zener',
      'transistor', 'opamp',
      'gate', 'latch', 'multiplier', 'delay',
      'keyboard', 'pen', 'speaker', 'ammeter', 'tracer',
    ]);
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
