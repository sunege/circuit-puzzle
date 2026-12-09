import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, validateBoard, withFixedParts } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { kitStage54 } from './kitFixture';
import { kitLines, kitMisfits, kitPlaced, kitRemaining, kitSpacingProblem, kitTypeKeys, kitTypeTotal } from './kit';
import type { Kit } from './kit';
import { constraintsOf, isKitStage, typeLimitOf } from './types';
import type { StageDef } from './types';
import { validateStage } from './validate';

describe('validateStage の kit', () => {
  it('想定解 + おまけの部品セットを読める', () => {
    const s = kitStage54();
    expect(isKitStage(s)).toBe(true);
    expect(s.kit?.resistor).toEqual({ count: 6, values: [470, 1000, 4700, 10000, 39000] });
    expect(s.kit?.transistor).toEqual({ count: 1, types: ['npn'] });
  });
  it('limits と同時に書けない', () => {
    const raw = { ...structuredClone(getStage(54)), kit: { transistor: { count: 1, types: ['npn'] } }, limits: { npn: 1 } };
    expect(() => validateStage(raw)).toThrow(/kit/);
  });
  it('正でない個数・不正なキー・空を拒否する', () => {
    const base = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
    delete base.limits;
    delete base.allowedValues;
    expect(() => validateStage({ ...base, kit: { transistor: { count: 0, types: ['npn'] } } })).toThrow();
    expect(() => validateStage({ ...base, kit: { transistor: 1 } })).toThrow();
    expect(() => validateStage({ ...base, kit: { resistor: { count: 2, values: [1234567] } } })).toThrow();
    expect(() => validateStage({ ...base, kit: {} })).toThrow();
    expect(() => validateStage({ ...base, kit: { resistor: { count: 2 } } })).toThrow(/values/); // 値のある種類は values が必須
    expect(() => validateStage({ ...base, kit: { resistor: { count: 2, values: [] } } })).toThrow(/values/);
    expect(() => validateStage({ ...base, kit: { resistor: { count: 2, values: [470, 470] } } })).toThrow(/重複/);
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['npn'], values: [1] } } })).toThrow(/values/); // 値のない種類は values を書けない
  });
  it('lab・custom・lesson とは同時に書けない', () => {
    const base = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
    delete base.limits;
    delete base.allowedValues;
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['npn'] } }, custom: true })).toThrow();
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['npn'] } }, lab: true })).toThrow();
    expect(() => validateStage({ ...base, id: 801, kit: { transistor: { count: 1, types: ['npn'] } }, lesson: true })).toThrow();
  });
  it('想定解が部品セットに収まらないと拒否する', () => {
    const base = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
    delete base.limits;
    delete base.allowedValues;
    const ref = (getStage(54).reference.parts.filter((p) => p.type === 'resistor').map((p) => p.value) as number[]).sort((a, b) => a - b);
    const values = [...new Set(ref)];
    // 数が足りない
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['npn'] }, resistor: { count: 1, values } } })).toThrow(/想定解が部品セットに収まりません: .*resistor/);
    // values にない値がある
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['npn'] }, resistor: { count: ref.length, values: values.slice(1) } } })).toThrow(/想定解が部品セットに収まりません: .*resistor:/);
  });
});

describe('typeLimitOf・constraintsOf・validateBoard', () => {
  const s = kitStage54();
  it('種類の上限は部品セットの合計(なければ 0)', () => {
    expect(typeLimitOf(s, 'resistor')).toBe(6); // 470×2・4.7k・10k・39k・1k
    expect(typeLimitOf(s, 'capacitor')).toBe(4);
    expect(typeLimitOf(s, 'npn')).toBe(1);
    expect(typeLimitOf(s, 'diode')).toBe(0);
  });
  it('constraintsOf: limits は種類の count、allowedValues は values', () => {
    const c = constraintsOf(s);
    expect(c.limits.resistor).toBe(6);
    expect(c.allowedValues?.capacitor).toEqual([1e-6, 1e-5, 1e-4]);
  });
  it('validateBoard: 種類の数を超える・values にない値は問題になる', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
    expect(validateBoard(b, constraintsOf(s))).toEqual([]);
    b = addPart(b, { type: 'resistor', x: 1, y: 3, value: 1000 }); // 同じ値を重ねても種類の数の中なら良い
    expect(validateBoard(b, constraintsOf(s))).toEqual([]);
    for (let i = 0; i < 5; i++) b = addPart(b, { type: 'resistor', x: 3, y: 1 + i * 2, value: 1000 });
    expect(validateBoard(b, constraintsOf(s)).join()).toContain('抵抗は 6 個までです(いま 7 個)');
    const odd = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 2200 });
    expect(validateBoard(odd, constraintsOf(s)).join()).toContain('使えない値');
  });
  it('部品セットの面の想定解は合格する', () => {
    const board = withFixedParts(s.fixedParts, s.reference, s.fixedWires);
    const ev = evaluateBoard(s, board);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
  });
});

describe('kitSpacingProblem・kitLines', () => {
  it('10 kΩ と 4.7 kΩ は通り、10 kΩ と 6.8 kΩ は問題になる', () => {
    expect(kitSpacingProblem({ resistor: { count: 2, values: [4700, 10000] } })).toBeNull();
    expect(kitSpacingProblem({ resistor: { count: 2, values: [10000, 6800] } })).toContain('6.8 kΩ');
  });
  it('ちょうど 2 倍は通る。電池・可変抵抗は見ない', () => {
    expect(kitSpacingProblem({ resistor: { count: 2, values: [1000, 2000] }, battery: { count: 2, values: [1.5, 3] } })).toBeNull();
    expect(kitSpacingProblem({ capacitor: { count: 2, values: [0.000001, 0.00001] }, inductor: { count: 2, values: [0.001, 0.0015] } })).toContain('インダクタ');
  });
  it('kitLines は種類ごとに 1 行(値のある種類は値つき・小さい順、ない種類は数だけ)', () => {
    expect(kitLines({ kit: { transistor: { count: 1, types: ['npn'] }, resistor: { count: 4, values: [4700, 470, 1800] }, diode: { count: 5 } } })).toEqual([
      '抵抗 × 4(470 Ω・1.8 kΩ・4.7 kΩ)',
      'ダイオード × 5',
      'トランジスタ × 1(NPN)',
    ]);
    expect(kitLines({ kit: { transistor: { count: 2, types: ['pnp', 'npn'] }, gate: { count: 3, types: ['gateXor', 'gateNand'] } } })).toEqual([
      'トランジスタ × 2(NPN・PNP)',
      '論理ゲート × 3(NAND・XOR)',
    ]);
    expect(kitTypeKeys({ resistor: { count: 2, values: [10000, 1000] } }, 'resistor')).toEqual(['resistor:1000', 'resistor:10000']);
    expect(kitTypeKeys({ diode: { count: 2 } }, 'diode')).toEqual(['diode']);
    expect(kitLines({})).toEqual([]);
  });
});

describe('まとまり(transistor・gate)の数え方(T267)', () => {
  const kit: Kit = { transistor: { count: 2, types: ['npn', 'pnp'] } };
  const parts = (...types: ('npn' | 'pnp' | 'nmos')[]) => types.reduce((b, type, i) => addPart(b, { type, x: 2, y: 1 + i * 3 }), EMPTY_BOARD);
  it('まとまり全体の数で数える(npn 1 + pnp 1 で残り 0、npn 2 も可)', () => {
    expect(kitTypeTotal(kit, 'npn')).toBe(2);
    expect(kitTypeTotal(kit, 'pnp')).toBe(2);
    expect(kitPlaced(parts('npn', 'pnp'), 'npn')).toBe(2);
    expect(kitRemaining(kit, parts('npn', 'pnp'), 'npn')).toBe(0);
    expect(kitRemaining(kit, parts('npn'), 'pnp')).toBe(1);
    expect(kitMisfits(kit, parts('npn', 'npn'))).toEqual([]);
  });
  it('types にない仲間は使えない', () => {
    expect(kitTypeTotal(kit, 'nmos')).toBe(0);
    expect(kitRemaining(kit, EMPTY_BOARD, 'nmos')).toBe(0);
    expect(kitTypeKeys(kit, 'nmos')).toEqual([]);
    expect(kitTypeKeys(kit, 'pnp')).toEqual(['pnp']);
    expect(kitMisfits(kit, parts('nmos'))).toContain('nmos');
  });
  it('kitMisfits は数を超えたまとまりの名前を返す', () => {
    expect(kitMisfits(kit, parts('npn', 'pnp', 'npn'))).toEqual(['transistor']);
  });
  it('validateBoard は familyLimits を超えると問題にする', () => {
    const s = { ...kitStage54(), kit: kit } as StageDef;
    const c = constraintsOf(s);
    expect(c.familyLimits).toEqual({ transistor: 2 });
    expect(validateBoard(parts('npn', 'pnp'), c).join()).not.toContain('トランジスタ');
    expect(validateBoard(parts('npn', 'pnp', 'npn'), c).join()).toContain('トランジスタは 2 個までです(いま 3 個)');
  });
});

describe('validateStage の kit のまとまり(T267)', () => {
  const base = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
  delete base.limits;
  delete base.allowedValues;
  it('仲間の種類を直接のキーに書くとエラー', () => {
    expect(() => validateStage({ ...base, kit: { npn: { count: 1 } } })).toThrow(/transistor の types/);
  });
  it('types が空・仲間でない種類・重複・values はエラー', () => {
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: [] } } })).toThrow(/types/);
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['gateAnd'] } } })).toThrow(/仲間/);
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['npn', 'npn'] } } })).toThrow(/重複/);
    expect(() => validateStage({ ...base, kit: { transistor: { count: 1, types: ['npn'], values: [1] } } })).toThrow(/values/);
  });
  it('types は PART_FAMILIES の順に直す', () => {
    const kit = { ...structuredClone(kitStage54().kit), transistor: { count: 1, types: ['pnp', 'npn'] } };
    const s = validateStage({ ...base, kit });
    expect(s.kit?.transistor?.types).toEqual(['npn', 'pnp']);
  });
});
