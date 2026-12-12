// カーブトレーサーのキット(T295): 品物・トレーサーの出し分け・回路例の欄・6 つの回路の評価。
import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { KIT_SAMPLES, kitKey } from '../stages/kitSamples';
import { LAB_STAGE, labStageFor } from '../stages/lab';
import { LAB_SAMPLES } from '../stages/labSamples';
import { TRACER_SAMPLES, tracerKey } from '../stages/tracerSamples';
import { placeCheck, trayTypes } from '../ui/placement';
import { goodCardState } from '../ui/shopGoodsModel';
import { GOODS, KIT_SYNTH_ID, KIT_TRACER_ID } from './economy';
import { buyGood, goodOf, ownsGood, sellGood } from './goods';
import { KIT_GROUP_ID, KIT_TRACER_GROUP_ID, canOpenExample, isLabExampleKey, labExampleFile, labExampleGraphMode, labExampleGroups, labExampleIsSound, labExampleParts, openLabExample } from './labExamples';
import { parseLabFile, stringifyLabFile } from './labFile';
import { createInitialSave, labUnlockedTypes } from './progress';
import type { SaveData } from './progress';
import type { LabFile } from './labFile';

const rich = (): SaveData => ({ ...createInitialSave(), coins: 2000 });
const bought = (): SaveData => buyGood(rich(), KIT_TRACER_ID);
const all = (): SaveData => ({ ...createInitialSave(), debugUnlockAll: true });
const evaluateLabFile = (file: LabFile) => evaluateBoard(labStageFor(file.settings), file.board);
const hasTracer = (s: SaveData): boolean => trayTypes(LAB_STAGE, s).includes('tracer');

describe('品物 kit-tracer', () => {
  it('種類 kit・1000 コイン・名前と一言。シンセの次に並ぶ', () => {
    expect(goodOf(KIT_TRACER_ID)).toMatchObject({ kind: 'kit', price: 1000, name: 'カーブトレーサーのキット', note: '部品の I-V 特性をグラフに描く' });
    expect(GOODS.filter((g) => g.kind === 'kit').map((g) => g.id)).toEqual([KIT_SYNTH_ID, KIT_TRACER_ID, 'kit-pen']); // お絵かきのキットは T300
  });
  it('1000 コインで買え、持っていると「持っている」。売ると戻る。シンセには影響しない', () => {
    const s = bought();
    expect(s.coins).toBe(1000);
    expect(ownsGood(s, KIT_TRACER_ID)).toBe(true);
    expect(ownsGood(s, KIT_SYNTH_ID)).toBe(false);
    expect(goodCardState(s, goodOf(KIT_TRACER_ID)!)).toMatchObject({ action: 'owned', label: '持っている', sell: 1000 });
    const back = sellGood(s, KIT_TRACER_ID);
    expect(back.coins).toBe(2000);
    expect(ownsGood(back, KIT_TRACER_ID)).toBe(false);
  });
  it('全開放では買わなくても使える(持っている扱い)', () => {
    expect(ownsGood(all(), KIT_TRACER_ID)).toBe(true);
    expect(goodCardState(all(), goodOf(KIT_TRACER_ID)!)).toMatchObject({ action: 'owned', sell: null, tag: '全開放' });
    expect(() => sellGood(all(), KIT_TRACER_ID)).toThrow();
  });
});

describe('トレーサーの出し分け', () => {
  it('なし → トレイに出ず、置けない。あり・全開放 → 出て、置ける。save なしは全部', () => {
    expect(hasTracer(createInitialSave())).toBe(false);
    expect(placeCheck(EMPTY_BOARD, LAB_STAGE, 'tracer', 4, 3, createInitialSave()).ok).toBe(false);
    expect(hasTracer(bought())).toBe(true);
    expect(placeCheck(EMPTY_BOARD, LAB_STAGE, 'tracer', 4, 3, bought()).ok).toBe(true);
    expect(hasTracer(all())).toBe(true);
    expect(labUnlockedTypes()).toContain('tracer');
  });
  it('シンセのキットだけではトレーサーは出ない(鍵盤もトレーサーのキットだけでは出ない)', () => {
    const synth = buyGood(rich(), KIT_SYNTH_ID);
    expect(hasTracer(synth)).toBe(false);
    expect(trayTypes(LAB_STAGE, bought())).not.toContain('keyboard');
  });
  it('トレーサーを含む回路のファイルは、キットなしでも開けて ivCurves がある', () => {
    for (const s of TRACER_SAMPLES.slice(0, 5)) {
      const parsed = parseLabFile(stringifyLabFile(s.file));
      expect('file' in parsed, s.title).toBe(true);
      if (!('file' in parsed)) continue;
      expect(evaluateLabFile(parsed.file).ivCurves, s.title).not.toBeNull();
    }
  });
});

const groupOf = (s: SaveData, id: number) => labExampleGroups(s).find((g) => g.id === id)!;

describe('回路例の欄「カーブトレーサーのキット」', () => {
  it('並びは 見本(0)→ ワールド → シンセ(99)→ トレーサー(98)→ お絵かき(97)。6 つの題', () => {
    const ids = labExampleGroups(createInitialSave()).map((g) => g.id);
    expect(ids.slice(-3)).toEqual([KIT_GROUP_ID, KIT_TRACER_GROUP_ID, 97]);
    expect(KIT_TRACER_GROUP_ID).toBe(98);
    expect(ids.slice(0, -3)).toEqual(Array.from({ length: 15 }, (_, i) => i));
    const g = groupOf(createInitialSave(), KIT_TRACER_GROUP_ID);
    expect(g.title).toBe('カーブトレーサーのキット');
    expect(g.items.map((i) => i.name)).toEqual(['抵抗はまっすぐ', 'ダイオード', 'LED', 'ツェナーダイオード', 'トランジスタ(NPN)', '中の仕組み']);
    expect(g.items.every((i) => i.kind === 'tracer' && !i.sound)).toBe(true);
  });
  it('なしでは 6 つとも閉じ、ありと全開放では開く。シンセのキットとは別', () => {
    const open = (s: SaveData): boolean[] => groupOf(s, KIT_TRACER_GROUP_ID).items.map((i) => i.open);
    expect(open(createInitialSave())).toEqual(Array(6).fill(false));
    expect(open(bought())).toEqual(Array(6).fill(true));
    expect(open(all())).toEqual(Array(6).fill(true));
    expect(open(buyGood(rich(), KIT_SYNTH_ID))).toEqual(Array(6).fill(false));
    expect(groupOf(bought(), KIT_GROUP_ID).items.some((i) => i.open)).toBe(false);
  });
  it('鍵は tracer:<題>。シンセの鍵と重ならず、見本の鍵とも区別できる。開けるのはキットがあるときだけ', () => {
    const keys = TRACER_SAMPLES.map((s) => tracerKey(s.title));
    expect(new Set([...keys, ...KIT_SAMPLES.map((s) => kitKey(s.title)), ...LAB_SAMPLES.map((s) => `sample:${s.title}`)]).size).toBe(keys.length + KIT_SAMPLES.length + LAB_SAMPLES.length);
    for (const k of keys) {
      expect(isLabExampleKey(k)).toBe(true);
      expect(canOpenExample(createInitialSave(), k)).toBe(false);
      expect(canOpenExample(bought(), k)).toBe(true);
      expect(labExampleFile(k)).not.toBeNull();
      expect(labExampleIsSound(k)).toBe(false);
    }
    expect(isLabExampleKey('tracer:ない題')).toBe(false);
    expect(openLabExample(createInitialSave(), keys[0], 0).lab?.example).toBeUndefined();
    expect(openLabExample(bought(), keys[1], 0).lab?.example).toBe(keys[1]);
  });
  it('開くグラフの種類: ①〜⑤ は I-V、⑥ は XY。それ以外の回路例は決めない', () => {
    expect(TRACER_SAMPLES.map((s) => labExampleGraphMode(tracerKey(s.title)))).toEqual(['iv', 'iv', 'iv', 'iv', 'iv', 'xy']);
    expect(labExampleGraphMode(kitKey(KIT_SAMPLES[0].title))).toBeUndefined();
    expect(labExampleGraphMode(undefined)).toBeUndefined();
  });
  it('カードの部品: ①〜⑤ にトレーサー、⑥ にはない', () => {
    expect(TRACER_SAMPLES.map((s) => labExampleParts(tracerKey(s.title)).includes('tracer'))).toEqual([true, true, true, true, true, false]);
  });
  it('どの回路も 15 × 13・観測時間 2 s で、盤の検証を通る', () => {
    for (const s of TRACER_SAMPLES) {
      expect(s.file.settings, s.title).toMatchObject({ durationS: 2, cols: 15, rows: 13 });
      expect(evaluateLabFile(s.file).issues, s.title).toEqual([]);
    }
  });
});

describe('6 つの回路の評価', () => {
  const run = (i: number) => {
    const file = TRACER_SAMPLES[i].file;
    const ev = evaluateBoard(labStageFor(file.settings), file.board);
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.sim?.short ?? null).toBeNull();
    return ev;
  };
  const extreme = (ev: ReturnType<typeof run>, which: 'max' | 'min') => {
    const c = (ev.ivCurves ?? [])[0];
    let k = 0;
    for (let n = 1; n < c.v.length; n++) if (which === 'max' ? c.v[n] > c.v[k] : c.v[n] < c.v[k]) k = n;
    return { v: c.v[k], mA: c.i[k] * 1e3 };
  };
  const near = (a: number, b: number, rel: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.abs(b) * rel);

  it('① 抵抗はまっすぐ: いちばん大きい v が 6.875 V・3.125 mA', () => {
    const p = extreme(run(0), 'max');
    near(p.v, 6.875, 1e-3);
    near(p.mA, 3.125, 1e-3);
  });
  it('② ダイオード: 0.79208 V・9.2079 mA', () => {
    const p = extreme(run(1), 'max');
    near(p.v, 0.79208, 1e-3);
    near(p.mA, 9.2079, 1e-3);
  });
  it('③ LED: 2.07921 V・7.9208 mA', () => {
    const p = extreme(run(2), 'max');
    near(p.v, 2.07921, 1e-3);
    near(p.mA, 7.9208, 1e-3);
  });
  it('④ ツェナー: いちばん小さい v が −5.10978 V・−4.8902 mA', () => {
    const p = extreme(run(3), 'min');
    near(p.v, -5.10978, 1e-3);
    near(p.mA, -4.8902, 1e-3);
  });
  it('⑤ トランジスタ: 線が 5 本で、それぞれのいちばん大きい v の電流が 1〜5 mA', () => {
    const ev = run(4);
    expect(ev.ivCurves).toHaveLength(5);
    (ev.ivCurves ?? []).forEach((c, k) => {
      let m = 0;
      for (let n = 1; n < c.v.length; n++) if (c.v[n] > c.v[m]) m = n;
      near(c.i[m] * 1e3, k + 1, 2e-3);
    });
  });
  it('⑥ 中の仕組み: OUT1 がいちばん大きいとき 電流1 は 8.22 mA(±1 %)。トレーサーはない', () => {
    const ev = run(5);
    expect(ev.ivCurves).toBeNull();
    const sim = ev.sim!;
    const node = ev.pointNodes?.['9,3'];
    expect(node).toBeDefined();
    const v = sim.voltages[node as number];
    let k = 0;
    for (let n = 1; n < v.length; n++) if (v[n] > v[k]) k = n;
    const ammeter = TRACER_SAMPLES[5].file.board.parts.find((p) => p.type === 'ammeter')!;
    near(sim.currents[ammeter.id][k] * 1e3, 8.22, 0.01);
  });
});

describe('品物の追加で変わらないもの', () => {
  it('addPart でトレーサーを置いた盤は、キットなしのセーブでも評価できる', () => {
    const b = addPart(EMPTY_BOARD, { type: 'tracer', x: 4, y: 3 });
    expect(evaluateBoard(LAB_STAGE, b).issues).toEqual([]);
  });
});
