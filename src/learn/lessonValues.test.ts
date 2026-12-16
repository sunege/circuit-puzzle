// 単元の面で使う値は、どれも盤面で選べる(T336)。候補にない値を足したら `board/items.ts` の LESSON_EXTRA_VALUES にも足す。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import { hasItemValue, itemKey, parseItemKey } from '../board/items';
import type { ValuedType } from '../board/model';
import { createInitialSave } from '../game/progress';
import { allSwapKeys, ownedDecadeGroups } from '../ui/swapModel';
import { trayItems } from '../ui/trayItems';
import { getLessonStage, lessonStages } from './stages';

describe('単元の面の値', () => {
  it('allowedValues と想定解の値は、品物のキーとして読める', () => {
    const unreadable: string[] = [];
    for (const stage of lessonStages()) {
      const allowed = Object.entries(stage.allowedValues ?? {}).flatMap(([type, values]) => values.map((v) => itemKey(type as ValuedType, v)));
      const used = stage.reference.parts.filter((p) => hasItemValue(p.type)).map((p) => itemKey(p.type, p.value));
      for (const key of [...allowed, ...used]) if (!parseItemKey(key)) unreadable.push(`${stage.id} ${key}`);
    }
    expect(unreadable).toEqual([]);
  });

  it('839 は 6 kΩ をトレイに出せて、交換でも選べる', () => {
    const stage = getLessonStage(839);
    const save = createInitialSave();
    const keys = ['resistor:1500', 'resistor:3000', 'resistor:6000'];
    expect(trayItems(save, stage, 'resistor')).toEqual(keys);
    const board = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
    expect(allSwapKeys(save, stage, board, board.parts.find((p) => p.id === 'p1')!)).toEqual(keys);
    expect(ownedDecadeGroups('resistor', keys)).toEqual([{ label: '1 kΩ台', keys }]);
  });

  it('allowedValues の値は、どれもトレイに出る(724 の電池 6 V・12 V など)', () => {
    const save = createInitialSave();
    const hidden: string[] = [];
    for (const stage of lessonStages()) {
      for (const [type, values] of Object.entries(stage.allowedValues ?? {})) {
        const keys = trayItems(save, stage, type as ValuedType);
        for (const v of values) if (!keys.includes(itemKey(type as ValuedType, v))) hidden.push(`${stage.id} ${type} ${v}`);
      }
    }
    expect(hidden).toEqual([]);
  });
});
