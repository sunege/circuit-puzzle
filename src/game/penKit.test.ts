// お絵かきのキット(T300): 品物・ペンの出し分け・回路例の欄・9 つの回路の評価。
import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { PEN_PRESETS } from '../board/pen';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from '../stages/evaluate';
import type { Evaluation } from '../stages/evaluate';
import { KIT_SAMPLES, kitKey } from '../stages/kitSamples';
import { LAB_STAGE, labStageFor } from '../stages/lab';
import { LAB_SAMPLES } from '../stages/labSamples';
import { PEN_SAMPLES, penKey } from '../stages/penSamples';
import { TRACER_SAMPLES, tracerKey } from '../stages/tracerSamples';
import { placeCheck, trayTypes } from '../ui/placement';
import { goodCardState } from '../ui/shopGoodsModel';
import { GOODS, KIT_PEN_ID, KIT_SYNTH_ID, KIT_TRACER_ID } from './economy';
import { buyGood, goodOf, ownsGood, sellGood } from './goods';
import { KIT_GROUP_ID, KIT_PEN_GROUP_ID, KIT_TRACER_GROUP_ID, canOpenExample, isLabExampleKey, labExampleFile, labExampleGraphMode, labExampleGroups, labExampleIsSound, labExampleParts, labExampleXySquare, openLabExample } from './labExamples';
import { parseLabFile, stringifyLabFile } from './labFile';
import { createInitialSave, labUnlockedTypes } from './progress';
import type { SaveData } from './progress';
import type { LabFile } from './labFile';

const rich = (): SaveData => ({ ...createInitialSave(), coins: 2000 });
const bought = (): SaveData => buyGood(rich(), KIT_PEN_ID);
const all = (): SaveData => ({ ...createInitialSave(), debugUnlockAll: true });
const evaluateLabFile = (file: LabFile) => evaluateBoard(labStageFor(file.settings), file.board);
const hasPen = (s: SaveData): boolean => trayTypes(LAB_STAGE, s).includes('pen');
const groupOf = (s: SaveData, id: number) => labExampleGroups(s).find((g) => g.id === id)!;

describe('品物 kit-pen', () => {
  it('種類 kit・1000 コイン・名前と一言。トレーサーの次に並ぶ', () => {
    expect(goodOf(KIT_PEN_ID)).toMatchObject({ kind: 'kit', price: 1000, name: 'お絵かきのキット', note: '描いた絵を XY 表示に出して、回路で形を変える' });
    expect(GOODS.filter((g) => g.kind === 'kit').map((g) => g.id)).toEqual([KIT_SYNTH_ID, KIT_TRACER_ID, KIT_PEN_ID]);
  });
  it('1000 コインで買え、持っていると「持っている」。売ると戻る。ほかのキットには影響しない', () => {
    const s = bought();
    expect(s.coins).toBe(1000);
    expect(ownsGood(s, KIT_PEN_ID)).toBe(true);
    expect(ownsGood(s, KIT_TRACER_ID)).toBe(false);
    expect(ownsGood(s, KIT_SYNTH_ID)).toBe(false);
    expect(goodCardState(s, goodOf(KIT_PEN_ID)!)).toMatchObject({ action: 'owned', label: '持っている', sell: 1000 });
    const back = sellGood(s, KIT_PEN_ID);
    expect(back.coins).toBe(2000);
    expect(ownsGood(back, KIT_PEN_ID)).toBe(false);
  });
  it('全開放では買わなくても使える(持っている扱い)', () => {
    expect(ownsGood(all(), KIT_PEN_ID)).toBe(true);
    expect(goodCardState(all(), goodOf(KIT_PEN_ID)!)).toMatchObject({ action: 'owned', sell: null, tag: '全開放' });
    expect(() => sellGood(all(), KIT_PEN_ID)).toThrow();
  });
});

describe('ペンの出し分け', () => {
  it('なし → トレイに出ず、置けない。あり・全開放 → 出て、置ける。save なしは全部', () => {
    expect(hasPen(createInitialSave())).toBe(false);
    expect(placeCheck(EMPTY_BOARD, LAB_STAGE, 'pen', 3, 5, createInitialSave()).ok).toBe(false);
    expect(hasPen(bought())).toBe(true);
    expect(placeCheck(EMPTY_BOARD, LAB_STAGE, 'pen', 3, 5, bought()).ok).toBe(true);
    expect(hasPen(all())).toBe(true);
    expect(labUnlockedTypes()).toContain('pen');
  });
  it('ほかのキットだけではペンは出ない(お絵かきのキットだけでは鍵盤・トレーサーも出ない)', () => {
    expect(hasPen(buyGood(rich(), KIT_SYNTH_ID))).toBe(false);
    expect(hasPen(buyGood(rich(), KIT_TRACER_ID))).toBe(false);
    expect(trayTypes(LAB_STAGE, bought())).not.toContain('keyboard');
    expect(trayTypes(LAB_STAGE, bought())).not.toContain('tracer');
  });
  it('ペンを含む回路のファイルは、キットなしでも開けて動く(絵が出る)', () => {
    for (const s of PEN_SAMPLES.slice(0, 7)) {
      const parsed = parseLabFile(stringifyLabFile(s.file));
      expect('file' in parsed, s.title).toBe(true);
      if (!('file' in parsed)) continue;
      const ev = evaluateLabFile(parsed.file);
      expect(ev.issues, s.title).toEqual([]);
      expect(ev.penPicture, s.title).not.toBeNull();
    }
  });
  it('addPart でペンを置いた盤は、キットなしのセーブでも評価できる', () => {
    const b = addPart(EMPTY_BOARD, { type: 'pen', x: 3, y: 5 });
    expect(evaluateBoard(LAB_STAGE, b).issues).toEqual([]);
  });
});

describe('回路例の欄「お絵かきのキット」', () => {
  it('並びは シンセ(99)→ トレーサー(98)→ お絵かき(97)→ 見本(0)→ ワールド。9 つの題', () => {
    const ids = labExampleGroups(createInitialSave()).map((g) => g.id);
    expect(ids.slice(-3)).toEqual([KIT_GROUP_ID, KIT_TRACER_GROUP_ID, KIT_PEN_GROUP_ID]);
    expect(KIT_PEN_GROUP_ID).toBe(97);
    expect(ids.slice(0, -3)).toEqual(Array.from({ length: 15 }, (_, i) => i));
    const g = groupOf(createInitialSave(), KIT_PEN_GROUP_ID);
    expect(g.title).toBe('お絵かきのキット');
    expect(g.items.map((i) => i.name)).toEqual(['ペンの絵をそのまま', '半分にする', '左右を反転', '上へずらす', '角を丸める', '斜めにする', '頭を切る', 'リサージュ', '円を描く']);
    expect(g.items.every((i) => i.kind === 'pen' && !i.sound)).toBe(true);
  });
  it('なしでは 9 つとも閉じ、ありと全開放では開く。ほかのキットとは別', () => {
    const open = (s: SaveData): boolean[] => groupOf(s, KIT_PEN_GROUP_ID).items.map((i) => i.open);
    expect(open(createInitialSave())).toEqual(Array(9).fill(false));
    expect(open(bought())).toEqual(Array(9).fill(true));
    expect(open(all())).toEqual(Array(9).fill(true));
    expect(open(buyGood(rich(), KIT_TRACER_ID))).toEqual(Array(9).fill(false));
    expect(groupOf(bought(), KIT_TRACER_GROUP_ID).items.some((i) => i.open)).toBe(false);
    expect(groupOf(buyGood(rich(), KIT_TRACER_ID), KIT_PEN_GROUP_ID).items.some((i) => i.open)).toBe(false);
  });
  it('鍵は pen:<題>。シンセ・トレーサー・見本の鍵と重ならない。開けるのはキットがあるときだけ', () => {
    const keys = PEN_SAMPLES.map((s) => penKey(s.title));
    const others = [...KIT_SAMPLES.map((s) => kitKey(s.title)), ...TRACER_SAMPLES.map((s) => tracerKey(s.title)), ...LAB_SAMPLES.map((s) => `sample:${s.title}`)];
    expect(new Set([...keys, ...others]).size).toBe(keys.length + others.length);
    for (const k of keys) {
      expect(isLabExampleKey(k)).toBe(true);
      expect(canOpenExample(createInitialSave(), k)).toBe(false);
      expect(canOpenExample(bought(), k)).toBe(true);
      expect(labExampleFile(k)).not.toBeNull();
      expect(labExampleIsSound(k)).toBe(false);
    }
    expect(isLabExampleKey('pen:ない題')).toBe(false);
    expect(openLabExample(createInitialSave(), keys[0], 0).lab?.example).toBeUndefined();
    expect(openLabExample(bought(), keys[4], 0).lab?.example).toBe(keys[4]);
  });
  it('開くと XY・縦横をそろえる(ペンのない ⑧⑨ も)。ほかの回路例は決めない', () => {
    const keys = PEN_SAMPLES.map((s) => penKey(s.title));
    expect(keys.map((k) => labExampleGraphMode(k))).toEqual(Array(9).fill('xy'));
    expect(keys.map((k) => labExampleXySquare(k))).toEqual(Array(9).fill(true));
    const t = tracerKey(TRACER_SAMPLES[0].title);
    expect(labExampleGraphMode(t)).toBe('iv');
    expect(labExampleXySquare(t)).toBe(false);
    expect(labExampleXySquare(kitKey(KIT_SAMPLES[0].title))).toBe(false);
    expect(labExampleXySquare(undefined)).toBe(false);
  });
  it('カードの部品: ①〜⑦ にペン、⑧⑨ にはない', () => {
    expect(PEN_SAMPLES.map((s) => labExampleParts(penKey(s.title)).includes('pen'))).toEqual([true, true, true, true, true, true, true, false, false]);
  });
  it('ペンはどれも 4 周で、絵は見本の点。どの回路も 15 × 13・観測時間 2 s で、盤の検証を通る', () => {
    for (const s of PEN_SAMPLES) {
      expect(s.file.settings, s.title).toMatchObject({ durationS: 2, cols: 15, rows: 13 });
      expect(evaluateLabFile(s.file).issues, s.title).toEqual([]);
      const pen = s.file.board.parts.find((p) => p.type === 'pen');
      if (pen) {
        expect(pen.pen?.loops, s.title).toBe(4);
        expect(PEN_PRESETS.some((p) => JSON.stringify(p.points) === JSON.stringify(pen.pen?.points)), s.title).toBe(true);
      }
    }
    expect(PEN_SAMPLES.map((s) => s.file.board.parts.find((p) => p.type === 'pen')?.pen?.points)).toEqual(
      ['星', '家', '旗', '魚', '四角', '四角', '星', undefined, undefined].map((n) => PEN_PRESETS.find((p) => p.name === n)?.points),
    );
  });
});

describe('9 つの回路の評価(t ≥ 1.5)', () => {
  const run = (i: number): Evaluation => {
    const ev = evaluateLabFile(PEN_SAMPLES[i].file);
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.sim?.short ?? null).toBeNull();
    return ev;
  };
  const series = (ev: Evaluation, label: string): Float64Array => readProbe(ev.sim!, ev.probes[ev.probeLabels.indexOf(label)]);
  const late = (ev: Evaluation, v: ArrayLike<number>): number[] => Array.from(ev.sim!.times).flatMap((t, k) => (t >= 1.5 ? [v[k]] : []));
  const range = (ev: Evaluation, v: ArrayLike<number>): [number, number] => {
    const xs = late(ev, v);
    return [Math.min(...xs), Math.max(...xs)];
  };
  const at = (ev: Evaluation, v: ArrayLike<number>, t: number): number => {
    const times = ev.sim!.times;
    let k = 0;
    for (let n = 1; n < times.length; n++) if (Math.abs(times[n] - t) < Math.abs(times[k] - t)) k = n;
    return v[k];
  };
  const TOL = 0.02;
  const close = (got: [number, number], want: [number, number]): void => {
    expect(got[0]).toBeCloseTo(want[0], 1);
    expect(Math.abs(got[0] - want[0])).toBeLessThanOrEqual(TOL);
    expect(Math.abs(got[1] - want[1])).toBeLessThanOrEqual(TOL);
  };

  it('① ペンの絵をそのまま: OUT1 −5〜5・OUT2 −4〜5', () => {
    const ev = run(0);
    close(range(ev, series(ev, 'OUT1')), [-5, 5]);
    close(range(ev, series(ev, 'OUT2')), [-4, 5]);
  });
  it('② 半分にする: OUT1 −1.5〜1.5・OUT2 −2〜2.5', () => {
    const ev = run(1);
    close(range(ev, series(ev, 'OUT1')), [-1.5, 1.5]);
    close(range(ev, series(ev, 'OUT2')), [-2, 2.5]);
  });
  it('③ 左右を反転: OUT1 −4〜3(元の旗は −3〜4)・OUT2 −5〜5', () => {
    const ev = run(2);
    close(range(ev, series(ev, 'OUT1')), [-4, 3]);
    close(range(ev, series(ev, 'OUT2')), [-5, 5]);
  });
  it('④ 上へずらす: OUT1 −5〜5・OUT2 −1.5〜4.5', () => {
    const ev = run(3);
    close(range(ev, series(ev, 'OUT1')), [-5, 5]);
    close(range(ev, series(ev, 'OUT2')), [-1.5, 4.5]);
  });
  it('⑤ 角を丸める: t = 1.5 で OUT1 = −4.00・OUT2 = −3.36', () => {
    const ev = run(4);
    expect(Math.abs(at(ev, series(ev, 'OUT1'), 1.5) - -4)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(at(ev, series(ev, 'OUT2'), 1.5) - -3.36)).toBeLessThanOrEqual(TOL);
  });
  it('⑥ 斜めにする: t = 1.5625 で OUT1 = 0・OUT2 = −2', () => {
    const ev = run(5);
    expect(Math.abs(at(ev, series(ev, 'OUT1'), 1.5625))).toBeLessThanOrEqual(TOL);
    expect(Math.abs(at(ev, series(ev, 'OUT2'), 1.5625) - -2)).toBeLessThanOrEqual(TOL);
  });
  it('⑦ 頭を切る: OUT2 の最大 0.743・最小 −4', () => {
    const ev = run(6);
    close(range(ev, series(ev, 'OUT2')), [-4, 0.743]);
  });
  it('⑧ リサージュ: t = 1.625 で OUT1 = −2.828・OUT2 = 4。ペンはない', () => {
    const ev = run(7);
    expect(ev.penPicture).toBeNull();
    expect(Math.abs(at(ev, series(ev, 'OUT1'), 1.625) - -2.828)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(at(ev, series(ev, 'OUT2'), 1.625) - 4)).toBeLessThanOrEqual(TOL);
  });
  it('⑨ 円を描く: OUT1 −2.83〜2.82・電流1 −2.83〜2.83 mA。測定点は OUT1 と電流計 1 つ', () => {
    const ev = run(8);
    expect(ev.penPicture).toBeNull();
    expect(ev.probeLabels).toEqual(['OUT1', '電流1']); // 電圧の測定点は OUT1 だけ、あとは電流計 1 つ
    const [lo, hi] = range(ev, series(ev, 'OUT1'));
    expect(Math.abs(lo - -2.83)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(hi - 2.82)).toBeLessThanOrEqual(TOL);
    const mA = range(ev, Array.from(series(ev, '電流1'), (a) => a * 1e3));
    close(mA, [-2.83, 2.83]);
  });
});
