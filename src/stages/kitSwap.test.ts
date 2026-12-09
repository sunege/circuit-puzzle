// 部品セットの面の「別の値に替えたら合格しない」(T259)。想定解の値のある部品を、部品セットの同じ種類の
// 残りのある別の値に 1 つ替えた盤は、どれも合格しない。例外は面 id → 「部品 id:品物のキー」の一覧に書く。
import { describe, expect, it } from 'vitest';
import { itemKey, parseItemKey, partItemKey } from '../board/items';
import { setPartValue, withFixedParts } from '../board/model';
import { evaluateBoard } from './evaluate';
import { allStages } from './index';

/** 合格してしまう置き換えの例外(面 id → `部品 id:品物のキー`)。今はなし。 */
const KIT_SWAP_EXCEPTIONS: Record<number, string[]> = {};

describe('部品セットの面: 想定解の値を別の値に替えると合格しない', () => {
  for (const stage of allStages().filter((s) => s.kit)) {
    it(`面 id ${stage.id}: ${stage.title}`, () => {
      const kit = stage.kit ?? {};
      const used = new Map<string, number>();
      for (const p of stage.reference.parts) used.set(partItemKey(p), (used.get(partItemKey(p)) ?? 0) + 1);
      const passing: string[] = [];
      let tried = 0;
      for (const part of stage.reference.parts) {
        if (part.fixed || part.value === undefined) continue;
        for (const [key, count] of Object.entries(kit)) {
          const item = parseItemKey(key);
          if (!item || item.type !== part.type || item.value === undefined || item.value === part.value) continue;
          if (count <= (used.get(key) ?? 0)) continue; // 残りのない値には替えられない
          const board = withFixedParts(stage.fixedParts, setPartValue(stage.reference, part.id, item.value), stage.fixedWires);
          const ev = evaluateBoard(stage, board);
          tried++;
          if (ev.judge?.passed !== false) passing.push(`${part.id}:${itemKey(item.type, item.value)}`);
        }
      }
      const allowed = KIT_SWAP_EXCEPTIONS[stage.id] ?? [];
      expect(passing.filter((k) => !allowed.includes(k)), `面 id ${stage.id}(試した ${tried} 通り)`).toEqual([]);
    });
  }

  it('20 面ある(T259 の時点)', () => {
    expect(allStages().filter((s) => s.kit).length).toBeGreaterThanOrEqual(20);
  });
});
