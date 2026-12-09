import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { saveLabSettings } from '../game/progress';
import { createInitialSave } from '../game/progress';
import { labSoundPlan } from '../ui/screens/labSoundPlayer';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { LAB_AUDIO_DT_S, LAB_MAX_STEPS, labDtFor, labStageDt, labStageFor, parseLabSettings } from './lab';
import { stageExampleFile } from './labExample';

const base = { durationS: 1, cols: 15, rows: 13 };
const source = (hz: number): BoardState => ({
  parts: [{ id: 'p2', type: 'acSource', x: 3, y: 10, rot: 90, params: { wave: 'sine', amplitude: 5, hz } }],
  wires: [],
});
const none: BoardState = { parts: [], wires: [] };

describe('parseLabSettings の音響モード(T269)', () => {
  it('mode と soundScaleV を読む', () => {
    expect(parseLabSettings({ ...base, mode: 'audio', soundScaleV: 5 })).toEqual({ ...base, mode: 'audio', soundScaleV: 5 });
    expect(parseLabSettings({ ...base, mode: 'audio' })).toEqual({ ...base, mode: 'audio' });
  });
  it('別の mode・soundScaleV だけ・音響で 5 s は読まない', () => {
    expect(parseLabSettings({ ...base, mode: 'x' })).toBeUndefined();
    expect(parseLabSettings({ ...base, soundScaleV: 5 })).toBeUndefined();
    expect(parseLabSettings({ ...base, durationS: 5, mode: 'audio' })).toBeUndefined();
    expect(parseLabSettings({ ...base, mode: 'audio', soundScaleV: 0 })).toBeUndefined();
  });
});

describe('labStageDt(音響モード)', () => {
  it('信号源がなければ 4e-5(0.6 s・2 s・4 s)', () => {
    for (const durationS of [0.6, 2, 4]) {
      const stage = labStageFor({ ...base, durationS, mode: 'audio' });
      expect(stage.labAudio).toBe(true);
      expect(labStageDt(stage, none)).toBeCloseTo(LAB_AUDIO_DT_S, 12);
      expect(Math.round(durationS / labStageDt(stage, none))).toBeLessThanOrEqual(LAB_MAX_STEPS);
    }
  });
  it('信号源 1 MHz なら labDtFor と同じ細かさ', () => {
    const stage = labStageFor({ ...base, durationS: 0.01, mode: 'audio' });
    expect(labStageDt(stage, source(1e6))).toBeCloseTo(labDtFor(0.01, source(1e6)), 12);
  });
  it('通常は今のまま', () => {
    expect(labStageDt(labStageFor({ ...base, durationS: 2 }), none)).toBeCloseTo(2e-4, 12);
  });
});

describe('音の面の回路例は音響モード', () => {
  it('id 101・84・36', () => {
    expect(stageExampleFile(getStage(101)).settings).toMatchObject({ mode: 'audio', soundScaleV: 5, dtS: 2e-5 });
    expect(stageExampleFile(getStage(84)).settings).toMatchObject({ mode: 'audio', soundScaleV: 2.5 });
    expect(stageExampleFile(getStage(36)).settings.mode).toBeUndefined();
  });
  it('すべての音の面の回路例の設定が読める', () => {
    for (let id = 1; id <= 120; id++) {
      let stage;
      try {
        stage = getStage(id);
      } catch {
        continue;
      }
      if (stage.sound === true) expect(parseLabSettings(stageExampleFile(stage).settings), `面 ${id}`).toBeDefined();
    }
  });
  it('音響の刻み 4e-5 で解いても想定解が合格する(id 101・103)', () => {
    for (const id of [101, 103]) {
      const stage = { ...getStage(id), dtS: LAB_AUDIO_DT_S };
      expect(evaluateBoard(stage, stage.reference).judge?.passed, `面 ${id}`).toBe(true);
    }
  });
});

describe('labSoundPlan', () => {
  it('音響・0.6 s・5 V', () => {
    expect(labSoundPlan({ labAudio: true, durationS: 0.6 }, { soundScaleV: 5 })).toEqual({ minSeconds: 0, fullScaleV: 5 });
  });
  it('音響・0.03 s はくり返す', () => {
    expect(labSoundPlan({ labAudio: true, durationS: 0.03 }, {}).minSeconds).toBe(1);
  });
  it('通常は今と同じ', () => {
    expect(labSoundPlan({ durationS: 0.6 }, { soundScaleV: 5 })).toEqual({ minSeconds: 1 });
  });
});

describe('saveLabSettings', () => {
  it('モードだけを変えても example は残る', () => {
    const settings = { ...base };
    const save0 = createInitialSave();
    const opened = { ...save0, lab: { settings, example: 'stage:30' } } as ReturnType<typeof createInitialSave>;
    expect(saveLabSettings(opened, { ...settings, mode: 'audio' }).lab?.example).toBe('stage:30');
    expect(saveLabSettings(opened, { ...settings, mode: 'audio', soundScaleV: 5 }).lab?.example).toBe('stage:30');
  });
});
