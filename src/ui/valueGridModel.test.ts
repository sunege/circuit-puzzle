import { describe, expect, it } from 'vitest';
import { countColumns, detailInsertIndex } from './valueGridModel';

describe('countColumns', () => {
  it('先頭と同じ行のチップを数える', () => {
    expect(countColumns([0, 0, 0, 0, 52, 52, 52])).toBe(4);
    expect(countColumns([10, 10.5, 62])).toBe(2);
  });

  it('1 行に収まれば全部、なければ 1', () => {
    expect(countColumns([0, 0, 0])).toBe(3);
    expect(countColumns([])).toBe(1);
  });
});

describe('detailInsertIndex', () => {
  it('選んだチップの行の最後のチップの後ろ', () => {
    expect(detailInsertIndex(0, 4, 24)).toBe(4);
    expect(detailInsertIndex(3, 4, 24)).toBe(4);
    expect(detailInsertIndex(4, 4, 24)).toBe(8);
    expect(detailInsertIndex(13, 5, 24)).toBe(15);
  });

  it('最後の行が欠けていれば末尾', () => {
    expect(detailInsertIndex(22, 5, 24)).toBe(24);
    expect(detailInsertIndex(0, 4, 1)).toBe(1);
  });

  it('範囲外は -1', () => {
    expect(detailInsertIndex(-1, 4, 24)).toBe(-1);
    expect(detailInsertIndex(24, 4, 24)).toBe(-1);
  });
});
