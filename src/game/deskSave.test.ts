import { describe, expect, it } from 'vitest';
import { isDeskMuted, parseDesk, recordTennisBest, setDeskMuted } from './deskSave';
import { createInitialSave } from './progress';
import { exportSave, importSave } from './save';

describe('parseDesk', () => {
  it('muted と tennisBest を読む', () => {
    expect(parseDesk({ muted: true, tennisBest: 12 })).toEqual({ muted: true, tennisBest: 12 });
    expect(parseDesk({ tennisBest: 0 })).toEqual({ tennisBest: 0 });
  });
  it('形が違う欄は捨て、何も残らなければ undefined', () => {
    expect(parseDesk({ muted: false })).toBeUndefined();
    expect(parseDesk({ muted: 'yes', tennisBest: -1 })).toBeUndefined();
    expect(parseDesk({ muted: true, tennisBest: 1.5 })).toEqual({ muted: true });
    expect(parseDesk({ tennisBest: '3' })).toBeUndefined();
    expect(parseDesk(null)).toBeUndefined();
    expect(parseDesk([true])).toBeUndefined();
    expect(parseDesk(undefined)).toBeUndefined();
  });
});

describe('setDeskMuted', () => {
  it('消す・戻す。戻して空になったら desk を省く', () => {
    const save = createInitialSave();
    const muted = setDeskMuted(save, true);
    expect(isDeskMuted(muted)).toBe(true);
    expect(muted.desk).toEqual({ muted: true });
    const back = setDeskMuted(muted, false);
    expect(isDeskMuted(back)).toBe(false);
    expect('desk' in back).toBe(false);
  });
  it('変わらなければ同じ save を返し、tennisBest は残す', () => {
    const save = createInitialSave();
    expect(setDeskMuted(save, false)).toBe(save);
    const withBest = recordTennisBest(save, 7);
    expect(setDeskMuted(setDeskMuted(withBest, true), false).desk).toEqual({ tennisBest: 7 });
  });
});

describe('recordTennisBest', () => {
  it('長いときだけ更新する', () => {
    const save = recordTennisBest(createInitialSave(), 5);
    expect(save.desk?.tennisBest).toBe(5);
    expect(recordTennisBest(save, 3)).toBe(save);
    expect(recordTennisBest(save, 9).desk?.tennisBest).toBe(9);
  });
});

describe('セーブへの読み書き', () => {
  it('desk を書き出して読み戻せる', () => {
    const save = recordTennisBest(setDeskMuted(createInitialSave(), true), 4);
    expect(importSave(exportSave(save)).desk).toEqual({ muted: true, tennisBest: 4 });
  });
  it('形が違えば捨てる・なければ省く', () => {
    const base = createInitialSave();
    expect('desk' in importSave(exportSave(base))).toBe(false);
    const broken = JSON.stringify({ ...base, desk: { muted: 1, tennisBest: -3 } });
    expect('desk' in importSave(broken)).toBe(false);
    const half = JSON.stringify({ ...base, desk: { muted: true, tennisBest: 'x' } });
    expect(importSave(half).desk).toEqual({ muted: true });
  });
});
