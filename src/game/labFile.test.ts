import { describe, expect, it } from 'vitest';
import { DEFAULT_LAB_SETTINGS, labInitialBoard } from '../stages/lab';
import { importLabFile, parseLabFile, stringifyLabFile, toLabFile, uniqueLabName } from './labFile';
import { labSlotsOf } from './labSlots';
import { createInitialSave } from './progress';

const settings = { durationS: 0.5, cols: 21, rows: 15 };
const board = {
  ...labInitialBoard(settings),
  parts: [...labInitialBoard(settings).parts, { id: 'p3', type: 'resistor' as const, x: 5, y: 5, rot: 0 as const, value: 1000 }],
};

function mutate(f: (o: Record<string, any>) => void): string {
  const o = JSON.parse(stringifyLabFile(toLabFile('テスト', settings, board))) as Record<string, any>;
  f(o);
  return JSON.stringify(o);
}

describe('labFile', () => {
  it('往復で同じ', () => {
    const file = toLabFile('テスト', settings, board);
    const r = parseLabFile(stringifyLabFile(file));
    expect('file' in r && r.file).toEqual(file);
  });

  it('熱雑音の設定も往復する(T139)', () => {
    const file = toLabFile('雑音', { ...settings, noise: true }, board);
    const r = parseLabFile(stringifyLabFile(file));
    expect('file' in r && r.file.settings.noise).toBe(true);
  });

  it.each([
    ['JSON でない', '{oops', 'JSON'],
    ['format 違い', mutate((o) => (o.format = 'x')), 'format'],
    ['版違い', mutate((o) => (o.version = 2)), 'version'],
    ['設定が候補にない', mutate((o) => (o.settings.durationS = -1)), '観測時間'],
    ['不明な部品', mutate((o) => (o.board.parts[0].type = 'warpdrive')), '知らない部品'],
    ['盤の外', mutate((o) => (o.board.parts[2].x = 99)), 'はみ出'],
    ['候補にない値', mutate((o) => (o.board.parts[2].value = 123)), '使えない値'],
  ])('%s は理由を返す', (_n, text, word) => {
    const r = parseLabFile(text);
    expect('error' in r).toBe(true);
    if ('error' in r) expect(r.error).toContain(word);
  });

  it('読み込みは今の盤面を退避してから開く', () => {
    const save = createInitialSave();
    const file = toLabFile('配る回路', settings, board);
    const next = importLabFile(save, file, { settings: DEFAULT_LAB_SETTINGS, board: labInitialBoard() }, new Date(2026, 10, 28, 14, 5).getTime());
    expect(next.lab?.board).toEqual(board);
    expect(next.lab?.currentName).toBe('配る回路');
    expect(labSlotsOf(next).map((s) => s.name)).toContain('(自動退避) 11/28 14:05');
    expect(uniqueLabName(next, '配る回路')).toBe('配る回路 (2)');
  });
});
