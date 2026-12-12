// シンセのキット(T286): 品物・鍵盤の出し分け・回路例の欄。
import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { GOODS, KIT_SYNTH_ID } from './economy';
import { buyGood, goodOf, ownsGood, sellGood } from './goods';
import { KIT_SAMPLES, kitKey } from '../stages/kitSamples';
import { LAB_STAGE } from '../stages/lab';
import { copySelection, pasteProblem } from '../ui/board/clipboard';
import { placeCheck, trayTypes } from '../ui/placement';
import { goodCardState } from '../ui/shopGoodsModel';
import { KIT_GROUP_ID, canOpenExample, isLabExampleKey, labExampleBarText, labExampleFile, labExampleGroups, labExampleIsSound, openLabExample } from './labExamples';
import { parseLabFile, stringifyLabFile } from './labFile';
import { openLabSlot, saveLabSlot } from './labSlots';
import { createInitialSave, labUnlockedTypes } from './progress';
import type { SaveData } from './progress';

const rich = (): SaveData => ({ ...createInitialSave(), coins: 2000 });
const bought = (): SaveData => buyGood(rich(), KIT_SYNTH_ID);
const all = (): SaveData => ({ ...createInitialSave(), debugUnlockAll: true });
const hasKeyboard = (s: SaveData): boolean => trayTypes(LAB_STAGE, s).includes('keyboard');

describe('品物 kit-synth', () => {
  it('種類 kit・1500 コイン・名前と一言', () => {
    expect(goodOf(KIT_SYNTH_ID)).toMatchObject({ kind: 'kit', price: 1500, name: 'シンセサイザーのキット' });
    expect(GOODS.filter((g) => g.kind === 'kit').map((g) => g.id)).toEqual([KIT_SYNTH_ID, 'kit-tracer', 'kit-pen']); // トレーサーのキットは T295、お絵かきのキットは T300
  });
  it('買うとコインが 1500 減り、売ると戻る', () => {
    const s = bought();
    expect(s.coins).toBe(500);
    expect(ownsGood(s, KIT_SYNTH_ID)).toBe(true);
    const back = sellGood(s, KIT_SYNTH_ID);
    expect(back.coins).toBe(2000);
    expect(ownsGood(back, KIT_SYNTH_ID)).toBe(false);
    expect(() => buyGood({ ...createInitialSave(), coins: 1499 }, KIT_SYNTH_ID)).toThrow();
  });
  it('全開放では買わずに使え、売れない', () => {
    const s = all();
    expect(ownsGood(s, KIT_SYNTH_ID)).toBe(true);
    const st = goodCardState(s, goodOf(KIT_SYNTH_ID)!);
    expect(st).toMatchObject({ action: 'owned', sell: null, tag: '全開放' });
    expect(() => sellGood(s, KIT_SYNTH_ID)).toThrow();
  });
  it('カードの札: 買う → 持っている(売れる)', () => {
    const good = goodOf(KIT_SYNTH_ID)!;
    expect(goodCardState(rich(), good)).toMatchObject({ action: 'buy', disabled: false, label: '買う 1500' });
    expect(goodCardState(createInitialSave(), good)).toMatchObject({ action: 'buy', disabled: true, note: 'コインが足りません' });
    expect(goodCardState(bought(), good)).toMatchObject({ action: 'owned', sell: 1500, tag: null });
  });
});

describe('鍵盤の出し分け', () => {
  const kb = { type: 'keyboard' as const, x: 4, y: 3, rot: 0 as const, params: { wave: 'saw' as const, amplitude: 5, hz: 440 } };
  it('キットなし → トレイに鍵盤が出ない・置けない', () => {
    const s = createInitialSave();
    expect(hasKeyboard(s)).toBe(false);
    expect(labUnlockedTypes(s)).not.toContain('keyboard');
    expect(placeCheck(EMPTY_BOARD, LAB_STAGE, 'keyboard', 4, 3, s).ok).toBe(false);
  });
  it('あり・全開放 → 出る・置ける', () => {
    for (const s of [bought(), all()]) {
      expect(hasKeyboard(s)).toBe(true);
      expect(placeCheck(EMPTY_BOARD, LAB_STAGE, 'keyboard', 4, 3, s).ok).toBe(true);
    }
    expect(labUnlockedTypes()).toContain('keyboard'); // save なしは全部
  });
  it('貼り付け: キットなしは鍵盤が入らず、あり・全開放は入る', () => {
    const board = addPart(EMPTY_BOARD, kb);
    const clip = copySelection(board, { parts: [board.parts[0].id], wires: [] });
    if (!clip) throw new Error('clip');
    expect(pasteProblem(EMPTY_BOARD, LAB_STAGE, clip, createInitialSave())).toContain('鍵盤');
    expect(pasteProblem(EMPTY_BOARD, LAB_STAGE, clip, bought())).toBeNull();
    expect(pasteProblem(EMPTY_BOARD, LAB_STAGE, clip, all())).toBeNull();
  });
  it('キットなしでも、鍵盤を含む回路ファイルは読み込め、盤に鍵盤が残る', () => {
    const file = KIT_SAMPLES[0].file;
    const r = parseLabFile(stringifyLabFile(file));
    if (!('file' in r)) throw new Error(r.error);
    const s = openLabSlot(saveLabSlot(createInitialSave(), 'もらった回路', r.file.settings, r.file.board, 0), 'もらった回路');
    expect(s.lab?.board?.parts.filter((p) => p.type === 'keyboard')).toHaveLength(1);
    expect(hasKeyboard(s)).toBe(false); // トレイには出ない
  });
});

describe('回路例の欄「シンセのキット」', () => {
  it('欄は 3 つ。キットなしは open: false、あり・全開放は open: true。♪ つき', () => {
    expect(KIT_SAMPLES).toHaveLength(3);
    for (const [save, open] of [[createInitialSave(), false], [bought(), true], [all(), true]] as const) {
      const g = labExampleGroups(save).find((x) => x.id === KIT_GROUP_ID)!;
      expect(g.id).toBe(KIT_GROUP_ID);
      expect(g.title).toBe('シンセのキット');
      expect(g.items).toHaveLength(3);
      for (const i of g.items) expect(i).toMatchObject({ kind: 'kit', open, sound: true, no: null });
      for (const i of g.items) expect(canOpenExample(save, i.key)).toBe(open);
    }
  });
  it('鍵が正しく、🔊 で OUT1 を鳴らす回路として扱う', () => {
    for (const s of KIT_SAMPLES) {
      expect(isLabExampleKey(kitKey(s.title))).toBe(true);
      expect(labExampleIsSound(kitKey(s.title))).toBe(true);
      expect(labExampleFile(kitKey(s.title))?.name).toBe(s.title);
    }
    expect(isLabExampleKey('kit:ない')).toBe(false);
  });
  it('開くと音響モード・観測 0.5 s で、盤に鍵盤 1 個と測定点 1 がある(スピーカーはない)', () => {
    for (const s of KIT_SAMPLES) {
      const key = kitKey(s.title);
      const opened = openLabExample(bought(), key, 0);
      expect(opened.lab?.example).toBe(key);
      expect(opened.lab?.settings).toMatchObject({ durationS: 0.5, mode: 'audio' });
      const board = opened.lab?.board;
      expect(board?.parts.filter((p) => p.type === 'keyboard')).toHaveLength(1);
      expect(board?.parts.some((p) => p.type === 'speaker')).toBe(false);
      expect(board?.markerOff ?? []).not.toContain('OUT1');
      expect(labExampleBarText(opened, board ?? EMPTY_BOARD)).toBe(`回路例: ${s.title}`);
    }
  });
  it('キットなしでは開けない(save は変わらない)。売ると錠前に戻るが、開いていた盤の鍵盤は残る', () => {
    const key = kitKey(KIT_SAMPLES[0].title);
    const none = createInitialSave();
    expect(openLabExample(none, key, 0)).toBe(none);
    const opened = openLabExample(bought(), key, 0);
    const sold = sellGood(opened, KIT_SYNTH_ID);
    expect(canOpenExample(sold, key)).toBe(false);
    expect(sold.lab?.board?.parts.some((p) => p.type === 'keyboard')).toBe(true);
    expect(hasKeyboard(sold)).toBe(false);
  });
});
