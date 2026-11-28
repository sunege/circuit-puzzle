import { describe, expect, it } from 'vitest';
import { evaluateBoard } from './evaluate';
import { CUSTOM_PREVIEW_ID, defaultGoal, defaultRemoved, newDraft, probeLabels, stageFromDraft, toggleRemoved } from './customDraft';
import { LAB_SAMPLES } from './labSamples';
import { withPlayerFixtures } from './types';

const divider = LAB_SAMPLES.find((s) => s.title === '分圧')!.file;

describe('customDraft', () => {
  it('既定は電池・信号源以外をすべて外す', () => {
    const removed = defaultRemoved(divider.board);
    const kept = divider.board.parts.filter((p) => !removed.includes(p.id));
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((p) => p.type === 'battery' || p.type === 'acSource')).toBe(true);
    expect(removed.length).toBe(divider.board.parts.length - kept.length);
  });
  it('切り替えで外す・残すが入れ替わる', () => {
    const id = defaultRemoved(divider.board)[0];
    const kept = toggleRemoved(divider.board, defaultRemoved(divider.board), id);
    expect(kept).not.toContain(id);
    expect(toggleRemoved(divider.board, kept, id)).toContain(id);
    const battery = divider.board.parts.find((p) => p.type === 'battery')!;
    expect(toggleRemoved(divider.board, [], battery.id)).toEqual([battery.id]);
  });
  it('目標の文の既定は測定点の数で変わる', () => {
    expect(defaultGoal(['OUT1'])).toBe('OUT1 の波形を目標に合わせよう');
    expect(defaultGoal(['OUT1', 'OUT2'])).toBe('OUT1・OUT2 の波形を目標に合わせよう');
    expect(newDraft(divider.settings, divider.board).goal).toBe(defaultGoal(probeLabels(divider.settings, divider.board)));
  });
  it('20 kΩ だけ外すと遊べる面になり、置けば合格する', () => {
    const draft = { ...newDraft(divider.settings, divider.board), title: '分圧', removed: ['p3'] };
    const r = stageFromDraft(draft, divider.settings, divider.board);
    expect('stage' in r).toBe(true);
    if (!('stage' in r)) return;
    expect(evaluateBoard(r.stage, withPlayerFixtures(r.stage, r.stage.reference)).judge?.passed).toBe(true);
  });
  it('題なし・21 文字・全部残すは理由が出る', () => {
    const base = { ...newDraft(divider.settings, divider.board), removed: ['p3'] };
    expect(stageFromDraft(base, divider.settings, divider.board)).toHaveProperty('error');
    expect(stageFromDraft({ ...base, title: 'あ'.repeat(21) }, divider.settings, divider.board)).toHaveProperty('error');
    expect(stageFromDraft({ ...base, title: 'x', removed: [] }, divider.settings, divider.board)).toHaveProperty('error');
  });
  it('試しの面の id は 999', () => expect(CUSTOM_PREVIEW_ID).toBe(999));
});
