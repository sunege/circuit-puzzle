import { describe, expect, it } from 'vitest';
import { getStage } from './index';
import { validateStage } from './validate';
import { BRIEF_MAX } from './validateCheck';
import { WORLDS } from './worlds';

describe('短い目標(brief)', () => {
  const later = WORLDS.filter((w) => w.id >= 9).flatMap((w) => w.stages.map(getStage));

  it('ワールド 9 以降で目標が 40 字を超える面は、短い目標を持つ', () => {
    const missing = later.filter((s) => [...s.goal].length > BRIEF_MAX && s.brief === undefined).map((s) => s.id);
    expect(missing).toEqual([]);
  });

  it('短い目標は全文と違い、40 字まで', () => {
    for (const s of later) {
      if (s.brief === undefined) continue;
      expect(s.brief).not.toBe(s.goal);
      expect([...s.brief].length).toBeLessThanOrEqual(BRIEF_MAX);
    }
  });

  it('長すぎる・「面 N」を含む・空の短い目標は読み込みで拒否する', () => {
    const raw = (brief: string): unknown => ({ ...JSON.parse(JSON.stringify(getStage(1))), brief });
    expect(() => validateStage(raw('あ'.repeat(BRIEF_MAX + 1)))).toThrow(/brief/);
    expect(() => validateStage(raw('面 3 と同じ'))).toThrow(/brief/);
    expect(() => validateStage(raw(''))).toThrow(/brief/);
    expect(validateStage(raw('OUT に 1.5 V')).brief).toBe('OUT に 1.5 V');
  });
});
