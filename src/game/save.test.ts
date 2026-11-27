import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { INITIAL_INVENTORY } from './economy';
import { applyClear, createInitialSave } from './progress';
import { exportSave, importSave, loadSave, parseSave, SAVE_KEY, writeSave, type KeyValueStorage } from './save';

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

const board: BoardState = {
  parts: [
    { id: 'p1', type: 'battery', x: 1, y: 2, rot: 90, value: 5 },
    { id: 'p2', type: 'acSource', x: 3, y: 2, rot: 0, params: { amplitude: 2, hz: 50, wave: 'square', offset: 1, extra: { amplitude: 0.5, hz: 400 } }, fixed: true },
  ],
  wires: [{ id: 'w1', from: { x: 1, y: 2 }, to: { x: 3, y: 2 } }],
};

function playedSave() {
  const s = applyClear(createInitialSave(), 1, { clear: true, precision: true, cost: false }, board).save;
  return { ...s, debutsGranted: [5] };
}

describe('セーブ', () => {
  it('書いて読むと同じデータ', () => {
    const storage = memoryStorage();
    const save = playedSave();
    writeSave(storage, save);
    expect(storage.data[SAVE_KEY]).toBeDefined();
    expect(loadSave(storage)).toEqual(save);
  });

  it('長さ 0・重複の配線を含む lastBoard は掃除して受け入れる(T56)', () => {
    const dirty: BoardState = {
      parts: board.parts,
      wires: [
        { id: 'w1', from: { x: 1, y: 2 }, to: { x: 1, y: 2 } },
        { id: 'w2', from: { x: 1, y: 2 }, to: { x: 3, y: 2 } },
        { id: 'w3', from: { x: 3, y: 2 }, to: { x: 1, y: 2 } },
      ],
    };
    const save = { ...playedSave() };
    save.stages = { ...save.stages, 1: { ...save.stages[1], lastBoard: dirty } };
    const parsed = parseSave(JSON.parse(JSON.stringify(save)));
    expect(parsed).not.toBeNull();
    expect(parsed?.stages[1].lastBoard?.wires.map((w) => w.id)).toEqual(['w2']);
  });

  it('インダクタを含む盤面と手持ちも読める(T44)', () => {
    const withCoil: BoardState = {
      parts: [...board.parts, { id: 'p3', type: 'inductor', x: 5, y: 2, rot: 0, value: 0.47 }],
      wires: board.wires,
    };
    const s = applyClear({ ...createInitialSave(), coins: 103 }, 1, { clear: true, precision: false, cost: false }, withCoil).save;
    const save = { ...s, inventory: { ...s.inventory, 'inductor:0.47': 2 } };
    const storage = memoryStorage();
    writeSave(storage, save);
    expect(loadSave(storage)).toEqual(save);
  });

  it('何もないときは初期データ', () => {
    expect(loadSave(memoryStorage())).toEqual(createInitialSave());
  });

  it('壊れた JSON は初期データ', () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: '{oops' }))).toEqual(createInitialSave());
  });

  it('別の形のデータは初期データ', () => {
    for (const bad of ['[]', 'null', '42', '{"version":2}', '{"version":1,"coins":-1,"inventory":{},"stages":{},"debutsGranted":[]}']) {
      expect(loadSave(memoryStorage({ [SAVE_KEY]: bad }))).toEqual(createInitialSave());
    }
  });

  it('getItem が例外を投げても初期データ', () => {
    const storage: KeyValueStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {},
    };
    expect(loadSave(storage)).toEqual(createInitialSave());
  });
});

describe('古い version のセーブ', () => {
  /** version 1〜3 の形(手持ちは種類ごと)。 */
  const old = (version: number, inventory: Record<string, number> = { battery: 1, resistor: 2 }): Record<string, unknown> => {
    const base = JSON.parse(exportSave(playedSave())) as Record<string, unknown>;
    return { ...base, version, inventory };
  };

  it('受け入れ: version 2 の { coins: 10, inventory: { resistor: 3, switch: 1 } } → コイン 45、初期の詰め合わせ、debutsGranted 空', () => {
    const parsed = parseSave({ version: 2, coins: 10, inventory: { resistor: 3, switch: 1 }, stages: {}, debutsGranted: [5] });
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe(4);
    expect(parsed?.coins).toBe(10 + 15 + 20);
    expect(parsed?.inventory).toEqual(INITIAL_INVENTORY);
    expect(parsed?.debutsGranted).toEqual([]);
  });

  for (const version of [1, 2, 3]) {
    it(`version ${version}: 手持ちをコインに換え、星・クリアは残して version 4 で返す`, () => {
      const parsed = parseSave(old(version));
      const cur = playedSave();
      expect(parsed?.version).toBe(4);
      expect(parsed?.coins).toBe(cur.coins + 10 + 2 * 5);
      expect(parsed?.inventory).toEqual(createInitialSave().inventory);
      expect(parsed?.debutsGranted).toEqual([]);
      expect(parsed?.stages[1].cleared).toBe(true);
      expect(parsed?.stages[1].stars).toEqual({ clear: true, precision: true, cost: false });
    });
  }

  it('version 1・2 は lastBoard を捨て、version 3 は残す', () => {
    expect(parseSave(old(1))?.stages[1].lastBoard).toBeUndefined();
    expect(parseSave(old(2))?.stages[1].lastBoard).toBeUndefined();
    expect(parseSave(old(3))?.stages[1].lastBoard).toEqual(board);
    expect(playedSave().stages[1].lastBoard).toBeDefined();
  });

  it('loadSave と importSave でも同じ移行(保存キーは v1 のまま)', () => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify(old(2, { resistor: 3, switch: 1 })) });
    const loaded = loadSave(storage);
    expect(loaded.version).toBe(4);
    expect(loaded.coins).toBe(playedSave().coins + 35);
    expect(loaded.stages[1].lastBoard).toBeUndefined();
    expect(loaded.stages[1].cleared).toBe(true);
    expect(importSave(JSON.stringify(old(3)))).toEqual(parseSave(old(3)));
  });

  it('createInitialSave は version 4', () => {
    expect(createInitialSave().version).toBe(4);
  });

  it('古い version でも中身が壊れていれば拒否する', () => {
    expect(parseSave({ ...old(1), coins: -1 })).toBeNull();
    expect(parseSave({ ...old(2), coins: -1 })).toBeNull();
    expect(parseSave(old(3, { laser: 1 }))).toBeNull();
    expect(parseSave(old(3, { 'resistor:1000': 1 }))).toBeNull(); // 古い版に品物のキーはない
  });
});

describe('parseSave', () => {
  it('中身の型が違うものを拒否する', () => {
    const base = JSON.parse(exportSave(playedSave())) as Record<string, unknown>;
    expect(parseSave(base)).not.toBeNull();
    expect(parseSave({ ...base, inventory: { 'battery:9': 1.5 } })).toBeNull();
    expect(parseSave({ ...base, inventory: { laser: 1 } })).toBeNull();
    expect(parseSave({ ...base, inventory: { battery: 1 } })).toBeNull(); // version 4 の電池は電圧つき
    expect(parseSave({ ...base, inventory: { 'resistor:1234': 1 } })).toBeNull();
    expect(parseSave({ ...base, inventory: { 'resistor:1000': 0, switch: 2 } })?.inventory).toEqual({ switch: 2 });
    expect(parseSave({ ...base, stages: { x: { cleared: true, stars: { clear: true, precision: true, cost: true } } } })).toBeNull();
    expect(parseSave({ ...base, stages: { 1: { cleared: true, stars: { clear: true } } } })).toBeNull();
    expect(parseSave({ ...base, stages: { 1: { cleared: true, stars: { clear: true, precision: true, cost: true }, lastBoard: { parts: [{}], wires: [] } } } })).toBeNull();
    expect(parseSave({ ...base, debutsGranted: ['5'] })).toBeNull();
  });
});

describe('書き出しと読み込み', () => {
  it('exportSave → importSave で同じデータ', () => {
    const save = playedSave();
    expect(importSave(exportSave(save))).toEqual(save);
  });

  it('不正な文字列は Error', () => {
    expect(() => importSave('not json')).toThrow(Error);
    expect(() => importSave('{"version":1}')).toThrow(Error);
    expect(() => importSave('')).toThrow(Error);
  });
});

describe('調整のある部品(T45)', () => {
  const withPot = (setting: unknown): unknown => {
    const base = JSON.parse(exportSave(playedSave())) as { stages: Record<string, { lastBoard: { parts: unknown[] } }> };
    base.stages['1'].lastBoard.parts.push({ id: 'p9', type: 'pot', x: 5, y: 5, rot: 0, value: 10000, setting });
    return base;
  };

  it('setting が 0〜1 の可変抵抗を含む盤面を読める', () => {
    const save = parseSave(withPot(0.411));
    expect(save?.stages[1].lastBoard?.parts.at(-1)).toMatchObject({ type: 'pot', setting: 0.411 });
  });

  it('setting が範囲外・ない・調整できない部品にある盤面は拒否する', () => {
    expect(parseSave(withPot(1.5))).toBeNull();
    expect(parseSave(withPot(-0.1))).toBeNull();
    expect(parseSave(withPot(undefined))).toBeNull();
    const base = JSON.parse(exportSave(playedSave())) as { stages: Record<string, { lastBoard: { parts: Record<string, unknown>[] } }> };
    base.stages['1'].lastBoard.parts[0].setting = 0.5; // 電池
    expect(parseSave(base)).toBeNull();
  });
});

describe('debugUnlockAll(T79)', () => {
  it('true は往復し、不正な値は捨てる', () => {
    const on = { ...createInitialSave(), debugUnlockAll: true as const };
    expect(parseSave(JSON.parse(exportSave(on)))?.debugUnlockAll).toBe(true);
    expect(parseSave({ ...createInitialSave(), debugUnlockAll: 'yes' })?.debugUnlockAll).toBeUndefined();
    expect(parseSave({ ...createInitialSave(), debugUnlockAll: false })).not.toHaveProperty('debugUnlockAll');
    expect(parseSave(createInitialSave())).not.toHaveProperty('debugUnlockAll');
  });
});
