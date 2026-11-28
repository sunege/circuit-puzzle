import { describe, expect, it } from 'vitest';
import { customStageFromLab, customIndexOf, customStageId } from '../stages/custom';
import { LAB_SAMPLES } from '../stages/labSamples';
import { addCustomStage, customKeyAt, customSectionVisible, recordCustomResult } from './customStages';
import { toLabFile } from './labFile';
import { encodeLabShare } from './labShare';
import { createInitialSave } from './progress';
import { decodeShareHash, shareHashOf } from './shareHash';
import { encodeStageShare, stageShareUrl, toStageFile } from './stageFile';

const divider = LAB_SAMPLES.find((s) => s.title === '分圧')!.file;
const made = customStageFromLab({ settings: divider.settings, board: divider.board, removed: ['p3'], mode: 'fill', title: '分圧', goal: '目標と同じに', tolerance: 0.05, sameTypeUnlimited: false, hints: [] });
if ('error' in made) throw new Error(made.error);
const stage = made.stage;

describe('共有の URL を読む(T110)', () => {
  it('#lab= と #stage= の種類と中身を返す。なければ null', () => {
    expect(shareHashOf('')).toBeNull();
    expect(shareHashOf('#foo=1')).toBeNull();
    expect(shareHashOf('#stage=')).toBeNull();
    expect(shareHashOf('#lab=abc')).toEqual({ kind: 'lab', encoded: 'abc' });
    expect(shareHashOf('#stage=xyz_-')).toEqual({ kind: 'stage', encoded: 'xyz_-' });
  });
  it('URL の組み立て', () => {
    expect(stageShareUrl('http://x/y?z#old', 'AB')).toBe('http://x/y?z#stage=AB');
  });
  const hasStreams = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  it.skipIf(!hasStreams)('復号: 問題・回路・壊れた文字列', async () => {
    const enc = await encodeStageShare(toStageFile(stage));
    const r = await decodeShareHash({ kind: 'stage', encoded: enc });
    expect('file' in r && r.kind === 'stage' && r.file.stage.title).toBe('分圧');
    const lab = await decodeShareHash({ kind: 'lab', encoded: await encodeLabShare(toLabFile('回路', divider.settings, divider.board)) });
    expect('kind' in lab && lab.kind).toBe('lab');
    expect(await decodeShareHash({ kind: 'stage', encoded: '!!!' })).toHaveProperty('error');
    // 回路の符号を問題として読むと理由が返る
    expect(await decodeShareHash({ kind: 'stage', encoded: await encodeLabShare(toLabFile('回路', divider.settings, divider.board)) })).toHaveProperty('error');
  });
});

describe('自作の問題の欄(T110)', () => {
  it('出す条件: 問題がある・実験室が開いている・授業モード', () => {
    const s0 = createInitialSave();
    expect(customSectionVisible(s0)).toBe(false);
    expect(customSectionVisible({ ...s0, classroom: true })).toBe(true);
    expect(customSectionVisible({ ...s0, debugUnlockAll: true })).toBe(true);
    expect(customSectionVisible({ ...s0, stages: { 10: { cleared: true, stars: { clear: true, precision: false, cost: false } } } })).toBe(true);
    expect(customSectionVisible(addCustomStage(s0, stage, 1).save)).toBe(true);
  });
  it('id と並びの番号の往復・key の引き当て・星の最高', () => {
    expect(customIndexOf(customStageId(3))).toBe(3);
    expect(customIndexOf(999)).toBeNull();
    const s1 = addCustomStage(createInitialSave(), stage, 1);
    expect(customKeyAt(s1.save, 0)).toBe(s1.key);
    expect(customKeyAt(s1.save, 1)).toBeNull();
    const a = recordCustomResult(s1.save, s1.key, { clear: true, precision: true, cost: false });
    const b = recordCustomResult(a, s1.key, { clear: true, precision: false, cost: false });
    expect(b.custom?.[0].best).toEqual({ clear: true, precision: true, cost: false });
  });
});
