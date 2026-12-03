import { describe, expect, it } from 'vitest';
import { GOODS } from '../game/economy';
import type { GoodDef } from '../game/economy';
import { buyGood, setLook } from '../game/goods';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { goodCardState } from './shopGoodsModel';

const good = (id: string): GoodDef => {
  const g = GOODS.find((x) => x.id === id);
  if (!g) throw new Error(id);
  return g;
};
const save = (coins: number, extra: Partial<SaveData> = {}): SaveData => ({ ...createInitialSave(), coins, ...extra });

describe('goodCardState', () => {
  it('持っていない: 買う(足りなければ押せず「コインが足りません」)', () => {
    expect(goodCardState(save(120), good('board-green'))).toMatchObject({ action: 'buy', disabled: false, label: '買う 120', note: null, sell: null, tag: null });
    expect(goodCardState(save(119), good('board-green'))).toMatchObject({ action: 'buy', disabled: true, note: 'コインが足りません' });
  });
  it('見た目を持っていて使っていない: 使う / 使っている: 使用中。買ったので売れる', () => {
    const s = buyGood(save(60), 'wire-red');
    expect(goodCardState(s, good('wire-red'))).toMatchObject({ action: 'use', label: '使う', sell: 60, tag: null });
    expect(goodCardState(setLook(s, 'wire', 'wire-red'), good('wire-red'))).toMatchObject({ action: 'using', label: '使用中', sell: 60 });
  });
  it('道具を持っている: 持っている(押せない)', () => {
    const s = buyGood(save(200), 'calc');
    expect(goodCardState(s, good('calc'))).toMatchObject({ action: 'owned', disabled: true, label: '持っている', sell: 200 });
  });
  it('授業モードで買っていない: 「授業モード」の札だけで、売れない', () => {
    const s = save(0, { classroom: true });
    expect(goodCardState(s, good('board-navy'))).toMatchObject({ action: 'use', sell: null, tag: '授業モード' });
    expect(goodCardState(s, good('calc'))).toMatchObject({ action: 'owned', sell: null, tag: '授業モード' });
    const bought = buyGood({ ...s, coins: 200 }, 'calc');
    expect(goodCardState(bought, good('calc'))).toMatchObject({ sell: 200, tag: null });
  });
});
