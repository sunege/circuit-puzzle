import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { allStages } from '../stages';
import { DEFAULT_LAB_SETTINGS, labInitialBoard } from '../stages/lab';
import { KIT_SAMPLES } from '../stages/kitSamples';
import { LAB_SAMPLES } from '../stages/labSamples';
import { displayNo } from '../stages/worlds';
import { parseLabFile, stringifyLabFile } from './labFile';
import {
  canOpenExample,
  KIT_GROUP_ID,
  KIT_PEN_GROUP_ID,
  KIT_TRACER_GROUP_ID,
  isLabExampleKey,
  labExampleBarText,
  labExampleFile,
  labExampleGraphMode,
  labExampleGroups,
  labExampleParts,
  labHasWork,
  openLabExample,
  partChips,
  partTypesOfBoard,
  resetLabExample,
  sampleKey,
  stageKey,
} from './labExamples';
import { labSlotsOf, newLabCircuit, openLabSlot, saveLabSlot } from './labSlots';
import { createInitialSave, saveLabBoard, saveLabSettings } from './progress';
import type { SaveData } from './progress';
import { exportSave, parseSave } from './save';

const cleared = (save: SaveData, ...ids: number[]): SaveData => ({
  ...save,
  stages: { ...save.stages, ...Object.fromEntries(ids.map((id) => [id, { cleared: true, stars: { clear: true, precision: false, cost: false } }])) },
});

describe('回路例の並び', () => {
  it('見本、ワールド 1〜15、シンセ・トレーサー・お絵かきのキットの順で、全 115 面と見本が並ぶ', () => {
    const groups = labExampleGroups(createInitialSave());
    expect(groups.map((g) => g.id)).toEqual([0, ...Array.from({ length: 15 }, (_, i) => i + 1), KIT_GROUP_ID, KIT_TRACER_GROUP_ID, KIT_PEN_GROUP_ID]);
    expect(groups[0].items).toHaveLength(LAB_SAMPLES.length);
    expect(groups[16].items).toHaveLength(KIT_SAMPLES.length);
    expect(groups.slice(1, 16).reduce((n, g) => n + g.items.length, 0)).toBe(allStages().length);
  });
  it('見本はいつも開け、面はクリア済みだけ開ける', () => {
    const save = cleared(createInitialSave(), 1, 31);
    const groups = labExampleGroups(save);
    expect(groups.slice(15).flatMap((g) => g.items).every((i) => !i.open)).toBe(true); // キットを持っていない
    expect(groups[0].items.every((i) => i.open)).toBe(true);
    const world1 = groups[1].items;
    expect(world1.slice(0, 2).map((i) => i.open)).toEqual([true, true]);
    expect(world1[2].open).toBe(false);
    expect(groups.slice(1, 15).flatMap((g) => g.items).filter((i) => i.open)).toHaveLength(2);
  });
  it('名前は、クリア済みなら回路の名前、まだなら面の題名。画面の面番号を持つ', () => {
    const save = cleared(createInitialSave(), 1);
    const items = labExampleGroups(save).flatMap((g) => g.items);
    const s1 = allStages().find((s) => s.id === 1);
    const s31 = allStages().find((s) => s.id === 31);
    expect(items.find((i) => i.key === stageKey(1))).toMatchObject({ name: s1?.circuitName, no: displayNo(1) });
    expect(items.find((i) => i.key === stageKey(31))).toMatchObject({ name: s31?.title, no: displayNo(31), open: false });
  });
  it('全開放では全部開け、名前は回路の名前', () => {
    const save: SaveData = { ...createInitialSave(), debugUnlockAll: true };
    const items = labExampleGroups(save).flatMap((g) => g.items);
    expect(items.every((i) => i.open)).toBe(true);
    expect(items.filter((i) => i.kind === 'stage').every((i) => i.name === allStages().find((s) => s.id === i.stageId)?.circuitName)).toBe(true);
  });
  it('音の面は sound、開けるかは canOpenExample と合う', () => {
    const save: SaveData = { ...createInitialSave(), debugUnlockAll: true };
    const items = labExampleGroups(save).flatMap((g) => g.items);
    expect(items.find((i) => i.stageId === 102)?.sound).toBe(true);
    expect(items.find((i) => i.stageId === 1)?.sound).toBe(false);
    expect(canOpenExample(createInitialSave(), stageKey(1))).toBe(false);
    expect(canOpenExample(createInitialSave(), sampleKey(LAB_SAMPLES[0].title))).toBe(true);
    expect(canOpenExample(save, 'stage:9999')).toBe(false);
  });
});

describe('使っている部品の種類', () => {
  it('電池・信号源・電流計・スピーカーを除き、カタログの順', () => {
    const board = [
      { type: 'speaker', x: 1, y: 1 },
      { type: 'capacitor', x: 2, y: 1 },
      { type: 'battery', x: 3, y: 1 },
      { type: 'resistor', x: 4, y: 1 },
      { type: 'acSource', x: 5, y: 1 },
      { type: 'ammeter', x: 6, y: 1 },
      { type: 'resistor', x: 7, y: 1 },
    ].reduce((b, p) => addPart(b, { ...p, rot: 0 } as Parameters<typeof addPart>[1]), EMPTY_BOARD);
    expect(partTypesOfBoard(board)).toEqual(['resistor', 'capacitor']);
  });
  it('4 つまで出し、超えたぶんは数', () => {
    expect(partChips(['resistor', 'capacitor', 'inductor'])).toEqual({ shown: ['resistor', 'capacitor', 'inductor'], more: 0 });
    expect(partChips(['resistor', 'capacitor', 'inductor', 'pot', 'switch', 'led'])).toEqual({ shown: ['resistor', 'capacitor', 'inductor', 'pot'], more: 2 });
  });
  it('面の回路例は、想定解と固定部品の種類を持つ(面 30 はオペアンプと抵抗)', () => {
    expect(labExampleParts(stageKey(30))).toEqual(expect.arrayContaining(['resistor', 'opamp']));
    expect(labExampleParts(stageKey(30))).not.toContain('battery');
  });
});

describe('回路例を開く・戻す', () => {
  const save = { ...createInitialSave(), debugUnlockAll: true as const };

  it('鍵から回路ファイルを作れ、書き出して読み直せる', () => {
    for (const key of [stageKey(30), stageKey(102), sampleKey(LAB_SAMPLES[0].title)]) {
      const file = labExampleFile(key);
      expect(file).not.toBeNull();
      expect(parseLabFile(stringifyLabFile(file!))).toHaveProperty('file');
    }
    expect(labExampleFile('stage:9999')).toBeNull();
    expect(isLabExampleKey('stage:30')).toBe(true);
    expect(isLabExampleKey('stage:48')).toBe(false);
    expect(isLabExampleKey('sample:なし')).toBe(false);
  });
  it('面 99(id 102)は観測時間 0.6 s で開く', () => {
    const s = openLabExample(save, stageKey(102), 1);
    expect(s.lab?.settings?.durationS).toBe(0.6);
    expect(s.lab?.example).toBe(stageKey(102));
  });
  it('開けない面は何も変えない', () => {
    const locked = createInitialSave();
    expect(openLabExample(locked, stageKey(30), 1)).toBe(locked);
  });
  it('初めの盤のままなら退避しない。盤を変えていれば「(自動退避)」に残す', () => {
    const fresh = openLabExample(save, stageKey(30), 1);
    expect(labSlotsOf(fresh).map((s) => s.name).some((n) => n.startsWith('(自動退避)'))).toBe(false);
    expect(labHasWork(save)).toBe(false);
    const edited = saveLabBoard(save, addPart(labInitialBoard(DEFAULT_LAB_SETTINGS), { type: 'resistor', x: 5, y: 5, rot: 0, value: 100 }));
    expect(labHasWork(edited)).toBe(true);
    const opened = openLabExample(edited, stageKey(30), 1);
    expect(labSlotsOf(opened).map((s) => s.name).some((n) => n.startsWith('(自動退避)'))).toBe(true);
    expect(labSlotsOf(opened).some((s) => s.name.startsWith('ステージ '))).toBe(true);
  });
  it('セーブを通してキーの順が変わった初めの盤は、置き換わる盤ではない', () => {
    const board = labInitialBoard(DEFAULT_LAB_SETTINGS);
    const reordered = JSON.parse(JSON.stringify(board, (_k, v: unknown) => (v && typeof v === 'object' && 'amplitude' in v ? Object.fromEntries(Object.entries(v).reverse()) : v)));
    expect(labHasWork(saveLabBoard(save, reordered))).toBe(false);
  });
  it('元に戻すは、盤と設定を最初の形にして鍵を保つ', () => {
    const opened = openLabExample(save, stageKey(30), 1);
    const edited = saveLabBoard(opened, { ...opened.lab!.board!, parts: opened.lab!.board!.parts.slice(1) });
    const back = resetLabExample(edited, stageKey(30));
    expect(back.lab?.board).toEqual(opened.lab?.board);
    expect(back.lab?.example).toBe(stageKey(30));
    expect(back.lab?.currentName).toBe(opened.lab?.currentName);
  });
});

describe('札が消える条件', () => {
  const opened = openLabExample({ ...createInitialSave(), debugUnlockAll: true }, stageKey(30), 1);
  const board = opened.lab!.board!;
  const settings = opened.lab!.settings!;

  it('開いた直後は札が出て、盤が空なら出ない', () => {
    expect(labExampleBarText(opened, board)).toMatch(/^回路例: ステージ \d+ /);
    expect(labExampleBarText(opened, EMPTY_BOARD)).toBeNull();
    expect(labExampleBarText(createInitialSave(), board)).toBeNull();
  });
  it('部品を動かす・値を変えるだけでは消えない', () => {
    const moved = saveLabBoard(opened, { ...board, parts: board.parts.map((p, i) => (i === 0 ? { ...p, x: p.x + 1 } : p)) });
    expect(moved.lab?.example).toBe(stageKey(30));
  });
  it('熱雑音の切り替えでは消えず、観測時間・盤の大きさを変えると消える', () => {
    expect(saveLabSettings(opened, { ...settings, noise: true }).lab?.example).toBe(stageKey(30));
    expect(saveLabSettings(opened, { ...settings, durationS: 4 }).lab?.example).toBeUndefined();
    expect(saveLabSettings(opened, { ...settings, cols: 27, rows: 19 }).lab?.example).toBeUndefined();
  });
  it('盤を全部消すと消える', () => {
    expect(saveLabBoard(opened, { ...board, parts: [], wires: [] }).lab?.example).toBeUndefined();
  });
  it('ほかの回路(保存した回路・新しい回路・回路例)を開くと消える', () => {
    const slotted = saveLabSlot(opened, 'A', DEFAULT_LAB_SETTINGS, labInitialBoard(), 2);
    expect(openLabSlot({ ...slotted, lab: { ...slotted.lab, example: stageKey(30) } }, 'A').lab?.example).toBeUndefined();
    expect(newLabCircuit(opened).lab?.example).toBeUndefined();
    expect(openLabExample(opened, stageKey(31), 3).lab?.example).toBe(stageKey(31));
  });
});

describe('セーブの example', () => {
  it('回路例の鍵は書き出して読み直せる', () => {
    const s = openLabExample({ ...createInitialSave(), debugUnlockAll: true }, stageKey(30), 1);
    expect(parseSave(JSON.parse(exportSave(s)))?.lab?.example).toBe(stageKey(30));
  });
  it('example のない古いセーブはそのまま読める', () => {
    const s = parseSave({ ...createInitialSave(), lab: { board: labInitialBoard(), settings: DEFAULT_LAB_SETTINGS } });
    expect(s?.lab?.board).toBeDefined();
    expect(s?.lab).not.toHaveProperty('example');
  });
  it('不正な値は捨てる', () => {
    for (const bad of ['stage:9999', 'sample:ない', 'abc', 5, null, {}]) {
      const s = parseSave({ ...createInitialSave(), lab: { board: labInitialBoard(), example: bad } });
      expect(s?.lab).not.toHaveProperty('example');
    }
  });
});

describe('回路例を開いたときのグラフの種類(T388)', () => {
  it('論理の判定の面はタイミング、ほかの面と見本は決めない', () => {
    expect(labExampleGraphMode(stageKey(71))).toBe('timing'); // 全加算器
    expect(labExampleGraphMode(stageKey(54))).toBeUndefined(); // 2 段増幅回路
    expect(labExampleGraphMode(sampleKey(LAB_SAMPLES[0].title))).toBeUndefined();
    for (const s of allStages().filter((x) => x.judge.type === 'logic' && isLabExampleKey(stageKey(x.id)))) {
      expect(labExampleGraphMode(stageKey(s.id)), `id ${s.id}`).toBe('timing');
    }
  });
});
