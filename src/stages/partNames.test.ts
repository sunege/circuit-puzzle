import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import { layoutAnnotations } from '../ui/board/labels';
import { stageMarkers } from './types';
import { getStage } from './index';
import { validateStage } from './validate';
import stage02 from './data/stage02.json';

const raw = (extra: Record<string, unknown>): unknown => ({ ...JSON.parse(JSON.stringify(stage02)), ...extra });
const firstFixedId = (stage02 as { fixedParts: { id: string }[] }).fixedParts[0].id;

describe('固定部品の名札 partNames(T276)', () => {
  it('読める', () => {
    const stage = validateStage(raw({ partNames: { [firstFixedId]: 'X' } }));
    expect(stage.partNames).toEqual({ [firstFixedId]: 'X' });
    expect(validateStage(raw({})).partNames).toBeUndefined();
  });

  it('固定部品にない id・空の名前はエラー', () => {
    expect(() => validateStage(raw({ partNames: { zzz: 'X' } }))).toThrow(/partNames/);
    expect(() => validateStage(raw({ partNames: { [firstFixedId]: '' } }))).toThrow(/partNames/);
  });

  it('4 つのステージの partNames の id は、どれも固定部品にある', () => {
    for (const id of [98, 102, 104, 112]) {
      const stage = getStage(id);
      expect(stage.partNames, `id ${id}`).toBeDefined();
      for (const pid of Object.keys(stage.partNames ?? {})) {
        expect(stage.fixedParts.some((p) => p.id === pid), `id ${id}: ${pid}`).toBe(true);
      }
    }
  });

  it('札の頭に「名前: 」が付く(2 行に分けた版も 1 行目の頭)', () => {
    const stage = getStage(98);
    const board = withFixedParts(stage.fixedParts, stage.reference);
    const names = new Map(Object.entries(stage.partNames ?? {}));
    const plain = layoutAnnotations(board, stageMarkers(stage));
    const tagged = layoutAnnotations(board, stageMarkers(stage), undefined, undefined, names);
    for (const [pid, name] of names) {
      const before = plain.get(pid)?.label?.text ?? '';
      const after = tagged.get(pid)?.label?.text ?? '';
      expect(after.startsWith(`${name}: `)).toBe(true);
      expect(after.replace(`${name}: `, '').replace('\n', ' ')).toBe(before.replace('\n', ' '));
    }
  });
});
