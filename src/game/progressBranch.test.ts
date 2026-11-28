import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD } from '../board/model';
import type { WorldDef } from '../stages/worlds';
import { applyClear, canPlay, createInitialSave, nextPlayableId, unlockSources } from './progress';

const ONE = { clear: true, precision: false, cost: false };
const cleared = (...ids: number[]) => ids.reduce((s, id) => applyClear(s, id, ONE, EMPTY_BOARD).save, createInitialSave());

// 面 4・5 のワールドは面 2 のクリアで開く(T103)。面 2 は初登場(PART_DEBUT_STAGE)の面。
const worlds: WorldDef[] = [
  { id: 1, title: 'a', stages: [1, 2, 3] },
  { id: 2, title: 'b', stages: [4, 5], opensAfter: 2 },
];

describe('ワールドの分かれ道(T103)', () => {
  it('最初の面は opensAfter のクリアで遊べ、並びの 1 つ前(面 3)では遊べない', () => {
    expect(canPlay(cleared(2), 4, worlds)).toBe(true);
    expect(canPlay(cleared(1, 3), 4, worlds)).toBe(false);
    expect(canPlay(createInitialSave(), 4, worlds)).toBe(false);
  });

  it('2 面目は 1 つ前のクリアだけで遊べ、面 3 のクリアでは遊べない', () => {
    expect(canPlay(cleared(4), 5, worlds)).toBe(true);
    expect(canPlay(cleared(3), 5, worlds)).toBe(false);
    expect(canPlay(cleared(2), 5, worlds)).toBe(false);
  });

  it('opensAfter のないワールドは今までどおり(面 3 は面 2 で遊べ、面 1 だけでは遊べない)', () => {
    expect(canPlay(cleared(2), 3, worlds)).toBe(true);
    expect(canPlay(cleared(1), 3, worlds)).toBe(false);
  });

  it('unlockSources は規則と同じ', () => {
    expect(unlockSources(4, worlds)).toEqual([2]);
    expect(unlockSources(5, worlds)).toEqual([4]);
    expect(unlockSources(3, worlds)).toEqual([2]);
    expect(unlockSources(1, worlds)).toEqual([]);
  });

  it('全開放は opensAfter も越える', () => {
    expect(canPlay({ ...createInitialSave(), debugUnlockAll: true }, 4, worlds)).toBe(true);
  });

  it('nextPlayableId: 次の面がまだ遊べなければ null', () => {
    expect(nextPlayableId(cleared(3), 3, worlds)).toBeNull();
    expect(nextPlayableId(cleared(2, 3), 3, worlds)).toBe(4);
    expect(nextPlayableId(cleared(4), 4, worlds)).toBe(5);
    expect(nextPlayableId(cleared(5), 5, worlds)).toBeNull();
  });
});
