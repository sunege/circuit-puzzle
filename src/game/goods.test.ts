import { describe, expect, it } from 'vitest';
import { GOODS } from './economy';
import { activeLook, boughtGood, buyGood, ownsGood, resetLook, sellGood, setLook } from './goods';
import { createInitialSave } from './progress';
import type { SaveData } from './progress';
import { parseSave } from './save';

const withCoins = (coins: number, extra: Partial<SaveData> = {}): SaveData => ({ ...createInitialSave(), coins, ...extra });

describe('GOODS', () => {
  it('id は重ならない', () => {
    expect(new Set(GOODS.map((g) => g.id)).size).toBe(GOODS.length);
  });
});

describe('buyGood', () => {
  it('120 コインで board-green が買え、所持金が 0 になる。2 回目は例外', () => {
    const s = buyGood(withCoins(120), 'board-green');
    expect(s.coins).toBe(0);
    expect(s.goods).toEqual(['board-green']);
    expect(() => buyGood({ ...s, coins: 500 }, 'board-green')).toThrow();
  });
  it('119 コインでは例外', () => {
    expect(() => buyGood(withCoins(119), 'board-green')).toThrow('コインが足りません');
  });
  it('知らない id は例外', () => {
    expect(() => buyGood(withCoins(1000), 'nope')).toThrow();
  });
  it('授業モードでもコインを払って買える', () => {
    const s = buyGood(withCoins(200, { classroom: true }), 'calc');
    expect(s.coins).toBe(0);
    expect(boughtGood(s, 'calc')).toBe(true);
  });
});

describe('sellGood', () => {
  it('買った値段が戻り、goods から消える。使っていた見た目も外れる', () => {
    let s = buyGood(withCoins(120), 'board-green');
    s = setLook(s, 'board', 'board-green');
    expect(s.look).toEqual({ board: 'board-green' });
    s = sellGood(s, 'board-green');
    expect(s.coins).toBe(120);
    expect(s.goods).toBeUndefined();
    expect(s.look).toBeUndefined();
  });
  it('配線の見た目は残る', () => {
    let s = buyGood(buyGood(withCoins(180), 'board-green'), 'wire-red');
    s = setLook(setLook(s, 'board', 'board-green'), 'wire', 'wire-red');
    s = sellGood(s, 'board-green');
    expect(s.look).toEqual({ wire: 'wire-red' });
    expect(s.goods).toEqual(['wire-red']);
  });
  it('買っていない品物は例外(授業モードでも)', () => {
    expect(() => sellGood(withCoins(0), 'board-green')).toThrow();
    expect(() => sellGood(withCoins(0, { classroom: true }), 'board-green')).toThrow();
  });
});

describe('ownsGood / boughtGood', () => {
  it('授業モード・全開放では買っていなくても持っている扱い', () => {
    for (const extra of [{ classroom: true as const }, { debugUnlockAll: true as const }]) {
      const s = withCoins(0, extra);
      expect(ownsGood(s, 'calc')).toBe(true);
      expect(boughtGood(s, 'calc')).toBe(false);
    }
    expect(ownsGood(withCoins(0), 'calc')).toBe(false);
    expect(ownsGood(withCoins(0, { classroom: true }), 'nope')).toBe(false);
  });
});

describe('setLook', () => {
  it('持っていない id・種類の違う id は例外', () => {
    const s = buyGood(withCoins(60), 'wire-red');
    expect(() => setLook(s, 'board', 'board-green')).toThrow();
    expect(() => setLook(s, 'board', 'wire-red')).toThrow();
    expect(() => setLook(s, 'wire', 'calc')).toThrow();
  });
  it('undefined で戻る', () => {
    let s = setLook(buyGood(withCoins(60), 'wire-red'), 'wire', 'wire-red');
    expect(activeLook(s)).toEqual({ wire: 'wire-red' });
    s = setLook(s, 'wire', undefined);
    expect(s.look).toBeUndefined();
    expect(activeLook(s)).toEqual({});
  });
  it('授業モードなら買っていない見た目も使え、コインは減らない', () => {
    const s = setLook(withCoins(5, { classroom: true }), 'board', 'board-navy');
    expect(s.coins).toBe(5);
    expect(activeLook(s)).toEqual({ board: 'board-navy' });
    // 授業モードを外すと当てない
    const off: SaveData = { ...s };
    delete off.classroom;
    expect(activeLook(off)).toEqual({});
  });
  it('resetLook で盤・配線とも戻る', () => {
    const s = setLook(setLook(withCoins(0, { classroom: true }), 'board', 'board-paper'), 'wire', 'wire-green');
    expect(resetLook(s).look).toBeUndefined();
  });
});

describe('parseSave の品物', () => {
  const base = { version: 4, coins: 0, inventory: {}, stages: {}, debutsGranted: [] };
  it('知らない id・重複の goods を捨てる', () => {
    const s = parseSave({ ...base, goods: ['wire-red', 'nope', 'wire-red', 3, 'calc'] });
    expect(s?.goods).toEqual(['wire-red', 'calc']);
  });
  it('持っていない品物・種類の違う look を捨てる', () => {
    const s = parseSave({ ...base, goods: ['wire-red'], look: { board: 'board-green', wire: 'wire-red' } });
    expect(s?.look).toEqual({ wire: 'wire-red' });
    const t = parseSave({ ...base, goods: ['wire-red'], look: { board: 'wire-red' } });
    expect(t?.look).toBeUndefined();
  });
  it('形違いならその項目だけ捨てる(セーブは読む)', () => {
    const s = parseSave({ ...base, coins: 7, goods: 'calc', look: 'x' });
    expect(s?.coins).toBe(7);
    expect(s?.goods).toBeUndefined();
    expect(s?.look).toBeUndefined();
  });
  it('授業モードなら買っていない見た目も残す', () => {
    const s = parseSave({ ...base, classroom: true, look: { board: 'board-navy' } });
    expect(s?.look).toEqual({ board: 'board-navy' });
  });
});
