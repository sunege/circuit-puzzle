import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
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
    { id: 'p2', type: 'acSource', x: 3, y: 2, rot: 0, params: { amplitude: 2, hz: 50 }, fixed: true },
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

describe('version 1 のセーブ', () => {
  const v1 = (): Record<string, unknown> => {
    const base = JSON.parse(exportSave(playedSave())) as Record<string, unknown>;
    return { ...base, version: 1 };
  };

  it('コイン・手持ち・星・支給済みは残し、lastBoard を捨てて version 2 で返す', () => {
    const old = v1();
    const parsed = parseSave(old);
    const cur = playedSave();
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe(2);
    expect(parsed?.coins).toBe(cur.coins);
    expect(parsed?.inventory).toEqual(cur.inventory);
    expect(parsed?.debutsGranted).toEqual(cur.debutsGranted);
    expect(parsed?.stages[1].cleared).toBe(true);
    expect(parsed?.stages[1].stars).toEqual({ clear: true, precision: true, cost: false });
    expect(parsed?.stages[1].lastBoard).toBeUndefined();
    expect(cur.stages[1].lastBoard).toBeDefined();
  });

  it('loadSave でも同じ(保存キーは v1 のまま)', () => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify(v1()) });
    const loaded = loadSave(storage);
    expect(loaded.version).toBe(2);
    expect(loaded.stages[1].lastBoard).toBeUndefined();
    expect(loaded.stages[1].cleared).toBe(true);
  });

  it('createInitialSave は version 2', () => {
    expect(createInitialSave().version).toBe(2);
  });

  it('version 1 でも中身が壊れていれば拒否する', () => {
    expect(parseSave({ ...v1(), coins: -1 })).toBeNull();
  });
});

describe('parseSave', () => {
  it('中身の型が違うものを拒否する', () => {
    const base = JSON.parse(exportSave(playedSave())) as Record<string, unknown>;
    expect(parseSave(base)).not.toBeNull();
    expect(parseSave({ ...base, inventory: { battery: 1.5 } })).toBeNull();
    expect(parseSave({ ...base, inventory: { laser: 1 } })).toBeNull();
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
