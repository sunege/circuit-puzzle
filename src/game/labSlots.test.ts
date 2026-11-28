import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { DEFAULT_LAB_SETTINGS, labInitialBoard } from '../stages/lab';
import { deleteLabSlot, labIsDirty, labSlotsOf, LAB_SLOT_MAX, newLabCircuit, openLabSlot, renameLabSlot, saveLabSlot } from './labSlots';
import { createInitialSave, saveLabBoard, saveLabSettings } from './progress';
import { parseSave } from './save';

const settings = DEFAULT_LAB_SETTINGS;
const board = labInitialBoard(settings);
const other: BoardState = { ...board, wires: [{ id: 'w1', from: { x: 1, y: 1 }, to: { x: 2, y: 1 } }] };

describe('saveLabSlot', () => {
  it('新しい順に並び、今の名前になる', () => {
    let s = saveLabSlot(createInitialSave(), 'A', settings, board, 1);
    s = saveLabSlot(s, 'B', settings, board, 2);
    expect(labSlotsOf(s).map((x) => x.name)).toEqual(['B', 'A']);
    expect(s.lab?.currentName).toBe('B');
  });
  it('同じ名前は上書きされ先頭に移る', () => {
    let s = saveLabSlot(createInitialSave(), 'A', settings, board, 1);
    s = saveLabSlot(s, 'B', settings, board, 2);
    s = saveLabSlot(s, ' A ', settings, other, 3);
    expect(labSlotsOf(s).map((x) => x.name)).toEqual(['A', 'B']);
    expect(labSlotsOf(s)[0].board).toEqual(other);
  });
  it('31 個目で一番古いものが落ちる', () => {
    let s = createInitialSave();
    for (let i = 0; i < LAB_SLOT_MAX + 1; i++) s = saveLabSlot(s, `n${i}`, settings, board, i);
    const names = labSlotsOf(s).map((x) => x.name);
    expect(names).toHaveLength(LAB_SLOT_MAX);
    expect(names).not.toContain('n0');
    expect(names[0]).toBe(`n${LAB_SLOT_MAX}`);
  });
  it('空の名前には番号を振る', () => {
    let s = saveLabSlot(createInitialSave(), '  ', settings, board, 1);
    s = saveLabSlot(s, '', settings, board, 2);
    expect(labSlotsOf(s).map((x) => x.name)).toEqual(['名前なし 2', '名前なし 1']);
  });
  it('名前は 30 文字まで', () => {
    const s = saveLabSlot(createInitialSave(), 'あ'.repeat(40), settings, board, 1);
    expect(labSlotsOf(s)[0].name).toHaveLength(30);
  });
});

describe('rename・delete・open', () => {
  const base = saveLabSlot(saveLabSlot(createInitialSave(), 'A', settings, board, 1), 'B', { ...settings, durationS: 5 }, other, 2);
  it('衝突は失敗、空も失敗', () => {
    expect('error' in renameLabSlot(base, 'A', 'B')).toBe(true);
    expect('error' in renameLabSlot(base, 'A', ' ')).toBe(true);
  });
  it('名前を変えると今の名前も追う', () => {
    const r = renameLabSlot(base, 'B', 'C');
    if ('error' in r) throw new Error(r.error);
    expect(labSlotsOf(r.save).map((x) => x.name)).toEqual(['C', 'A']);
    expect(r.save.lab?.currentName).toBe('C');
  });
  it('消す', () => {
    const s = deleteLabSlot(base, 'B');
    expect(labSlotsOf(s).map((x) => x.name)).toEqual(['A']);
    expect(s.lab?.currentName).toBeUndefined();
  });
  it('開くと盤面・設定・名前が入れ替わる', () => {
    const s = openLabSlot(base, 'B');
    expect(s.lab?.board).toEqual(other);
    expect(s.lab?.settings?.durationS).toBe(5);
    expect(s.lab?.currentName).toBe('B');
  });
  it('盤面・設定の保存でスロットと名前は残る。新しい回路は名前を外す', () => {
    const s = saveLabSettings(saveLabBoard(base, other), settings);
    expect(labSlotsOf(s)).toHaveLength(2);
    expect(s.lab?.currentName).toBe('B');
    const n = newLabCircuit(s);
    expect(n.lab?.currentName).toBeUndefined();
    expect(labSlotsOf(n)).toHaveLength(2);
  });
  it('未保存の変更の判定', () => {
    expect(labIsDirty(createInitialSave(), board)).toBe(false);
    expect(labIsDirty(createInitialSave(), other)).toBe(true);
    expect(labIsDirty(base, other)).toBe(false); // 名前は B(盤面 other)
    expect(labIsDirty(base, board)).toBe(true);
  });
});

describe('parseSave の往復', () => {
  it('slots と currentName が残り、壊れた slot は捨てられる', () => {
    const s = saveLabSlot(saveLabSlot(createInitialSave(), 'A', settings, board, 1), 'B', settings, other, 2);
    const raw = JSON.parse(JSON.stringify(s)) as { lab: { slots: Array<{ board: { parts: Array<{ type: string }> } }> } };
    expect(parseSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
    raw.lab.slots[1].board.parts[0].type = 'unknown';
    const back = parseSave(raw);
    expect(back?.lab?.slots?.map((x) => x.name)).toEqual(['B']);
    expect(back?.lab?.currentName).toBe('B');
  });
});
