import { describe, expect, it } from 'vitest';
import { parseLabFile, stringifyLabFile } from '../game/labFile';
import type { LabFile } from '../game/labFile';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from './evaluate';
import { labAmmeterNames } from './labCurrent';
import { labStageFor, parseLabSettings } from './lab';
import { exampleMarkerLabels, labSizeFor, stageExampleFile } from './labExample';
import { allStages, getStage } from './index';
import type { StageDef } from './types';
import { displayNo } from './worlds';

/** 面の想定解の測定点ごとの波形(面の probes の並び)。 */
function stageSeries(stage: StageDef): Float64Array[] {
  const ev = evaluateBoard(stage, stage.reference);
  if (!ev.sim) throw new Error(`ステージ ${stage.id}: ${ev.issues.join(' / ')}`);
  return ev.probes.map((p) => readProbe(ev.sim!, p));
}

/** 写したファイルを実験室で解いた、面の probes と同じ並びの波形。 */
function labSeries(stage: StageDef, file: LabFile): Float64Array[] {
  const lab = labStageFor(file.settings);
  const ev = evaluateBoard(lab, file.board);
  if (!ev.sim) throw new Error(`ステージ ${stage.id}: 実験室で解けません: ${ev.issues.join(' / ')}`);
  const names = labAmmeterNames(file.board);
  const labels = exampleMarkerLabels(stage);
  return stage.probes.map((p) => {
    const label = p.kind === 'voltage' ? labels.find((l) => l.stage === p.marker)?.lab : names.find((n) => n.id === p.fixedPartId)?.label;
    const i = ev.probeLabels.indexOf(label ?? '');
    if (i < 0) throw new Error(`ステージ ${stage.id}: 測定点 ${p.label} が実験室にありません`);
    return readProbe(ev.sim!, ev.probes[i]);
  });
}

function mismatch(stage: StageDef): string | null {
  const parsed = parseLabFile(stringifyLabFile(stageExampleFile(stage)));
  if ('error' in parsed) return `読み込めない: ${parsed.error}`;
  const want = stageSeries(stage);
  const got = labSeries(stage, parsed.file);
  for (let k = 0; k < want.length; k++) {
    if (want[k].length !== got[k].length) return `測定点 ${k}: 点の数が違う ${want[k].length} / ${got[k].length}`;
    const ptp = Math.max(1e-9, Math.max(...want[k]) - Math.min(...want[k]));
    let worst = 0;
    for (let i = 0; i < want[k].length; i++) worst = Math.max(worst, Math.abs(want[k][i] - got[k][i]));
    if (worst > ptp * 1e-3) return `測定点 ${k}: 最大の差 ${worst} (振れ幅 ${ptp})`;
  }
  return null;
}

describe('stageExampleFile', () => {
  it('全面の写した回路が、面と同じ波形になる', () => {
    const bad: string[] = [];
    for (const s of allStages()) {
      let why: string | null;
      try {
        why = mismatch(s);
      } catch (e) {
        why = e instanceof Error ? e.message : String(e);
      }
      if (why) bad.push(`ステージ ${displayNo(s.id)}(id ${s.id}): ${why}`);
    }
    expect(bad).toEqual([]);
  }, 600000);
});

describe('stageExampleFile の写し方', () => {
  it('名前は「面 N 回路の名前」。固定の印はすべて外れ、設定は面の観測時間と刻み', () => {
    const s = getStage(30);
    const f = stageExampleFile(s);
    expect(f.name).toBe(`ステージ ${displayNo(30)} ${s.circuitName}`);
    expect(f.board.parts.some((p) => p.fixed)).toBe(false);
    expect(f.board.wires.some((w) => w.fixed)).toBe(false);
    expect(f.settings.durationS).toBe(s.durationS);
    expect(f.settings.dtS).toBe(s.dtS ?? 1e-3);
    expect(f.settings.noise).toBeUndefined();
  });

  it('GND の行が実験室の最下段にそろい、盤は面が入る一番小さな大きさ', () => {
    for (const s of allStages()) {
      const f = stageExampleFile(s);
      const z = labSizeFor(s);
      expect(z).not.toBeNull();
      expect({ cols: f.settings.cols, rows: f.settings.rows }).toEqual(z);
      expect(s.ground.y + (f.settings.rows - s.board.rows)).toBe(f.settings.rows - 1);
      const smaller = [{ cols: 15, rows: 13 }, { cols: 21, rows: 15 }].filter((q) => q.cols < f.settings.cols);
      for (const q of smaller) expect(s.board.cols <= q.cols && s.board.rows <= q.rows).toBe(false);
    }
  });

  it('盤が 21×15 より大きい面(id 68・71・90)は 27×19', () => {
    for (const id of [68, 71, 90]) {
      const f = stageExampleFile(getStage(id));
      expect(f.settings).toMatchObject({ cols: 27, rows: 19 });
      expect(mismatch(getStage(id))).toBeNull();
    }
  });

  it('箱の面(44〜47)は箱の中身が見える部品・配線として入る', () => {
    for (const id of [44, 45, 46, 47]) {
      const s = getStage(id);
      const box = s.blackBox!;
      const f = stageExampleFile(s);
      expect(f.board.parts.length).toBeGreaterThanOrEqual(box.parts.length);
      expect(f.board.parts.some((p) => p.id.startsWith('box-'))).toBe(false);
      expect(f.board.parts.filter((p) => p.id.startsWith('bx')).length).toBe(box.parts.length);
      expect(mismatch(s)).toBeNull();
    }
  });

  it('スイッチの時刻は部品の timing に写る(id 5 の 1 s・id 99 のキーの 0.05 s)', () => {
    const sw = stageExampleFile(getStage(5)).board.parts.find((p) => p.type === 'switch');
    expect(sw?.timing).toEqual({ start: 0, flips: [1] });
    const spdt = stageExampleFile(getStage(7)).board.parts.find((p) => p.type === 'spdt');
    expect(spdt?.timing).toEqual({ start: 0, flips: [2] });
    const key = stageExampleFile(getStage(99)).board.parts.find((p) => p.type === 'switch');
    expect(key?.timing).toEqual({ start: 0, flips: [0.05, 0.35] });
    const on0 = stageExampleFile(getStage(17)).board.parts.find((p) => p.type === 'switch');
    expect(on0?.timing?.start).toBe(1);
  });

  it('AM ラジオ(刻み 2e-7)とシンセ(刻み 1e-5)は面の観測時間・刻みのまま同じ波形', () => {
    const am = getStage(86);
    const fam = stageExampleFile(am);
    expect(fam.settings).toMatchObject({ durationS: 0.006, dtS: 2e-7 });
    expect(mismatch(am)).toBeNull();
    const synth = getStage(98);
    const fs = stageExampleFile(synth);
    expect(fs.settings).toMatchObject({ durationS: 0.3, dtS: 1e-5 });
    expect(mismatch(synth)).toBeNull();
  });

  it('電流の面は電流計の値で合う(測る電圧がなければ OUT1 を残す)', () => {
    const s = getStage(3);
    expect(s.probes.every((p) => p.kind === 'current')).toBe(true);
    const f = stageExampleFile(s);
    expect(f.board.markerOff).toEqual(['OUT2', 'OUT3']);
    expect(mismatch(s)).toBeNull();
  });

  it('測定点は面の測定点の位置(ずらしたあと)に置き、使わないものは消す', () => {
    const s = getStage(30);
    const f = stageExampleFile(s);
    const labels = exampleMarkerLabels(s);
    expect(labels[0]).toEqual({ stage: s.probes[0].kind === 'voltage' ? s.probes[0].marker : '', lab: 'OUT1' });
    expect(f.board.markerOff).toEqual(['OUT3']);
    const home = labStageFor(f.settings).markers.find((m) => m.label === 'OUT1')!;
    const m = s.markers.find((q) => q.label === labels[0].stage)!;
    const to = f.board.markerMoves?.OUT1 ?? home;
    expect({ x: to.x, y: to.y }).toEqual({ x: m.x, y: m.y + (f.settings.rows - s.board.rows) });
  });
});

describe('LabSettings.dtS', () => {
  it('dtS のある設定・一覧にない観測時間を読み、古い設定(dtS なし)はそのまま', () => {
    expect(parseLabSettings({ durationS: 0.006, cols: 15, rows: 13, dtS: 2e-7 })).toEqual({ durationS: 0.006, cols: 15, rows: 13, dtS: 2e-7 });
    expect(parseLabSettings({ durationS: 2, cols: 15, rows: 13 })).toEqual({ durationS: 2, cols: 15, rows: 13 });
    expect(parseLabSettings({ durationS: 0.6, cols: 21, rows: 15, dtS: 1e-5, noise: true })).toEqual({ durationS: 0.6, cols: 21, rows: 15, dtS: 1e-5, noise: true });
  });
  it('不正な dtS・観測時間は読まない', () => {
    expect(parseLabSettings({ durationS: 2, cols: 15, rows: 13, dtS: 'x' })).toBeUndefined();
    expect(parseLabSettings({ durationS: 2, cols: 15, rows: 13, dtS: 1e-8 })).toBeUndefined();
    expect(parseLabSettings({ durationS: 2, cols: 15, rows: 13, dtS: 1e-6 })).toBeUndefined(); // 200 万ステップ
    expect(parseLabSettings({ durationS: 0, cols: 15, rows: 13 })).toBeUndefined();
    expect(parseLabSettings({ durationS: Infinity, cols: 15, rows: 13 })).toBeUndefined();
  });
  it('dtS のある LabFile は書き出して読み直せる。古い形式の LabFile(dtS なし)も読める', () => {
    const f = stageExampleFile(getStage(86));
    const r = parseLabFile(stringifyLabFile(f));
    expect('file' in r && r.file.settings).toEqual(f.settings);
    const old = { ...f, settings: { durationS: 2, cols: 15, rows: 13 }, board: { parts: [], wires: [], markerOff: ['OUT3'] } };
    const r2 = parseLabFile(JSON.stringify(old));
    expect('file' in r2 && r2.file.settings.dtS).toBeUndefined();
  });
  it('dtS のある設定の実験室の面は、信号源に合わせず dtS で解く', () => {
    const lab = labStageFor({ durationS: 0.6, cols: 15, rows: 13, dtS: 1e-5 });
    expect(lab.dtS).toBe(1e-5);
    expect(lab.labDtFixed).toBe(true);
    expect(labStageFor({ durationS: 2, cols: 15, rows: 13 }).labDtFixed).toBeUndefined();
  });
});
