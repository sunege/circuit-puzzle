import { describe, expect, it } from 'vitest';
import { customStageFromLab } from '../stages/custom';
import { LAB_SAMPLES } from '../stages/labSamples';
import type { StageDef } from '../stages/types';
import { addCustomStage, recordCustomResult, removeCustomStage } from './customStages';
import { createInitialSave } from './progress';
import { exportSave, parseSave } from './save';
import { customKeyOf, decodeStageShare, encodeStageShare, fnv1a32, parseStageFile, stringifyStageFile, toStageFile } from './stageFile';

const divider = LAB_SAMPLES.find((s) => s.title === '分圧')!.file;

const make = (mode: 'blank' | 'fill', title = '分圧を作ろう'): StageDef => {
  const r = customStageFromLab({ settings: divider.settings, board: divider.board, removed: ['p3'], mode, title, goal: '目標と同じに', tolerance: 0.05, sameTypeUnlimited: false, hints: ['20 kΩ'] });
  if ('error' in r) throw new Error(r.error);
  return r.stage;
};

const errorOf = (text: string): string => {
  const r = parseStageFile(text);
  return 'error' in r ? r.error : '';
};

describe('問題のファイル(T108)', () => {
  const stage = make('fill');
  const file = toStageFile(stage);

  it('書き出し → 読み込みで同じ面に戻る', () => {
    expect(file.format).toBe('circuit-puzzle/stage');
    expect(file.version).toBe(1);
    expect(parseStageFile(stringifyStageFile(file))).toEqual({ file });
  });

  it('id は 0 にそろえる', () => {
    const r = parseStageFile(stringifyStageFile({ ...file, stage: { ...stage, id: 1003 } }));
    expect('file' in r && r.file.stage.id).toBe(0);
  });

  it('壊れたファイルは理由を返す', () => {
    expect(errorOf('{')).toMatch(/JSON/);
    expect(errorOf(JSON.stringify({ ...file, format: 'circuit-puzzle/lab' }))).toMatch(/format/);
    expect(errorOf(JSON.stringify({ ...file, version: 2 }))).toMatch(/version 2/);
    expect(errorOf(JSON.stringify({ ...file, stage: 'x' }))).toMatch(/stage/);
    const { custom: _c, ...plain } = stage;
    void _c;
    expect(errorOf(JSON.stringify({ ...file, stage: plain }))).toMatch(/custom/);
    expect(errorOf(JSON.stringify({ ...file, stage: { ...stage, title: '' } }))).toMatch(/title/);
    // 想定解を空にすると、何も置かなくても合格する
    expect(errorOf(JSON.stringify({ ...file, stage: { ...stage, reference: { parts: [], wires: [] } } }))).toBe('部品を置かなくても目標と同じになります');
    // 上限を 0 にすると想定解が上限を超えて不正
    expect(errorOf(JSON.stringify({ ...file, stage: { ...stage, limits: {} } }))).toMatch(/想定解/);
  });

  it('key は stringifyStageFile の FNV-1a(16 進 8 桁)', () => {
    expect(fnv1a32('')).toBe('811c9dc5');
    expect(fnv1a32('a')).toBe('e40c292c');
    expect(customKeyOf(stage)).toBe(fnv1a32(stringifyStageFile(file)));
    expect(customKeyOf(stage)).toMatch(/^[0-9a-f]{8}$/);
    expect(customKeyOf({ ...stage, id: 1001 })).toBe(customKeyOf(stage));
    expect(customKeyOf(make('blank'))).not.toBe(customKeyOf(stage));
  });
});

const hasStreams = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

describe.skipIf(!hasStreams)('問題の URL 共有(T108)', () => {
  const file = toStageFile(make('blank'));

  it('encode → decode で戻る。base64url', async () => {
    const enc = await encodeStageShare(file);
    expect(enc).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeStageShare(enc)).toEqual({ file });
  });

  it('壊れた文字列は error', async () => {
    expect(await decodeStageShare('!!!')).toHaveProperty('error');
    expect(await decodeStageShare('AAAA')).toHaveProperty('error');
  });
});

describe('自作の問題の保存(T108)', () => {
  const a = make('fill');
  const b = make('blank', '分圧(白紙)');

  it('addCustomStage: 同じ key は増やさない', () => {
    const r1 = addCustomStage(createInitialSave(), a, 100);
    expect(r1.added).toBe(true);
    expect(r1.save.custom).toEqual([{ key: customKeyOf(a), stage: a, addedAt: 100 }]);
    const r2 = addCustomStage(r1.save, { ...a, id: 1000 }, 200);
    expect(r2.added).toBe(false);
    expect(r2.save).toBe(r1.save);
    const r3 = addCustomStage(r2.save, b, 300);
    expect(r3.save.custom?.map((e) => e.key)).toEqual([customKeyOf(a), customKeyOf(b)]);
  });

  it('recordCustomResult: 星は論理和、クリアの印。コインは変えない。removeCustomStage', () => {
    const s0 = addCustomStage(addCustomStage(createInitialSave(), a, 1).save, b, 2).save;
    const key = customKeyOf(a);
    const s1 = recordCustomResult(s0, key, { clear: true, precision: false, cost: true });
    const s2 = recordCustomResult(s1, key, { clear: false, precision: true, cost: false });
    expect(s2.custom?.[0].cleared).toBe(true);
    expect(s2.custom?.[0].best).toEqual({ clear: true, precision: true, cost: true });
    expect(s2.custom?.[1].cleared).toBeUndefined();
    expect(s2.coins).toBe(s0.coins);
    expect(recordCustomResult(s2, 'ffffffff', { clear: true, precision: true, cost: true })).toBe(s2);
    const s3 = removeCustomStage(s2, key);
    expect(s3.custom?.map((e) => e.key)).toEqual([customKeyOf(b)]);
    expect(removeCustomStage(s3, customKeyOf(b)).custom).toBeUndefined();
    expect(removeCustomStage(s3, 'ffffffff')).toBe(s3);
  });

  it('保存の往復。壊れた項目・同じ key の 2 つ目は捨てる', () => {
    const s0 = recordCustomResult(addCustomStage(addCustomStage(createInitialSave(), a, 1).save, b, 2).save, customKeyOf(b), { clear: true, precision: false, cost: false });
    const back = parseSave(JSON.parse(exportSave(s0)));
    expect(back?.version).toBe(4);
    expect(back?.custom).toEqual(s0.custom);

    const raw = JSON.parse(exportSave(s0)) as { custom: unknown[] };
    raw.custom.push({ key: 'zz', stage: a, addedAt: 3 }, { ...(raw.custom[0] as object) }, { key: '01234567', stage: { ...a, title: '' }, addedAt: 4 }, 'x');
    expect(parseSave(raw)?.custom?.length).toBe(2);
    expect(parseSave({ ...raw, custom: 'x' })?.custom).toBeUndefined();
  });
});
