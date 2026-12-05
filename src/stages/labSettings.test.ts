import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import { createInitialSave, saveLabBoard, saveLabSettings } from '../game/progress';
import { parseSave } from '../game/save';
import { clearDynamicStage, setDynamicStage } from './dynamic';
import { getStage } from './index';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE, LAB_STAGE_ID, labStageFor, labInitialBoard, fitLabBoard, parseLabSettings } from './lab';
import { validateStage } from './validate';
import stage06 from './data/stage06.json';

describe('実験室の設定(T91)', () => {
  it('既定の設定は今の実験室と同じ', () => {
    const s = labStageFor(DEFAULT_LAB_SETTINGS);
    expect(s.board).toEqual({ cols: 15, rows: 13 });
    expect(s.markers).toEqual([
      { label: 'OUT1', x: 12, y: 3 },
      { label: 'OUT2', x: 12, y: 8 },
      { label: 'OUT3', x: 12, y: 10 },
    ]);
    expect(s.ground).toEqual({ y: 12 });
    expect(s.dtS).toBeCloseTo(2e-4, 12);
    expect(s).toEqual(LAB_STAGE);
    expect(labInitialBoard().parts.map((p) => [p.x, p.y])).toEqual([[0, 8], [3, 10]]);
  });

  it('27×19・0.01 s は dtS 1e-6 で検証を通る', () => {
    const s = labStageFor({ durationS: 0.01, cols: 27, rows: 19 });
    expect(s.dtS).toBeCloseTo(1e-6, 12);
    expect(s.ground.y).toBe(18);
    expect(s.markers[0]).toMatchObject({ label: 'OUT1', x: 24, y: 9 });
    expect(() => validateStage(JSON.parse(JSON.stringify(s)))).not.toThrow();
  });

  it('0.01 s・1e-6 で方形波 → 1 kΩ → 100 nF が警告なしに動く', () => {
    const r = simulate(
      {
        nodeCount: 3,
        elements: [
          { kind: 'acSource', id: 'v', pos: 1, neg: 0, wave: 'square', amplitude: 5, hz: 1000 },
          { kind: 'resistor', id: 'r', a: 1, b: 2, ohms: 1000 },
          { kind: 'capacitor', id: 'c', a: 2, b: 0, farads: 100e-9 },
        ],
      },
      { duration: 0.01, dt: 1e-6 },
    );
    expect(r.warnings).toEqual([]);
    expect(r.times).toHaveLength(10001);
  });

  it('ふつうの面の dtS 3e-4 は検証エラー、実験室は範囲外(刻みが細かすぎ・ステップ過多)がエラー', () => {
    expect(() => validateStage({ ...stage06, dtS: 3e-4 })).toThrow(/dtS/);
    const s = JSON.parse(JSON.stringify(LAB_STAGE));
    expect(() => validateStage({ ...s, dtS: 1e-7 })).toThrow(/dtS/);
    expect(() => validateStage({ ...s, dtS: 1e-5 })).toThrow(/dtS/); // 2 s / 1e-5 = 20 万ステップ
  });

  it('parseLabSettings は候補外を捨てる', () => {
    expect(parseLabSettings({ durationS: 0.5, cols: 21, rows: 15 })).toEqual({ durationS: 0.5, cols: 21, rows: 15 });
    expect(parseLabSettings({ durationS: 0, cols: 15, rows: 13 })).toBeUndefined();
    expect(parseLabSettings({ durationS: 3, cols: 15, rows: 13 })).toEqual({ durationS: 3, cols: 15, rows: 13 }); // 一覧にない観測時間も受ける(T242)
    expect(parseLabSettings({ durationS: 2, cols: 16, rows: 13 })).toBeUndefined();
    expect(parseLabSettings({ durationS: 2, cols: 15, rows: 15 })).toBeUndefined();
    expect(parseLabSettings(5)).toBeUndefined();
  });

  it('保存の往復で settings が残り、盤面を保存しても消えない', () => {
    const settings = { durationS: 0.1, cols: 27, rows: 19 };
    let save = saveLabSettings(createInitialSave(), settings);
    save = saveLabBoard(save, labInitialBoard(settings));
    const back = parseSave(JSON.parse(JSON.stringify(save)));
    expect(back?.lab?.settings).toEqual(settings);
    expect(back?.lab?.board).toBeDefined();
  });

  it('setDynamicStage した面が getStage で返り、clear で既定に戻る', () => {
    const s = labStageFor({ durationS: 0.5, cols: 21, rows: 15 });
    setDynamicStage(s);
    expect(getStage(LAB_STAGE_ID)).toBe(s);
    clearDynamicStage(LAB_STAGE_ID);
    expect(getStage(LAB_STAGE_ID)).toBe(LAB_STAGE);
  });

  it('fitLabBoard は盤に入らない部品・線を捨てる', () => {
    const board = {
      parts: [{ id: 'a', type: 'resistor' as const, x: 20, y: 3, rot: 0 as const, value: 100 }, ...labInitialBoard().parts],
      wires: [{ id: 'w', from: { x: 0, y: 0 }, to: { x: 20, y: 0 } }],
    };
    const fit = fitLabBoard(board, DEFAULT_LAB_SETTINGS);
    expect(fit.parts.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(fit.wires).toEqual([]);
    expect(fitLabBoard(labInitialBoard(), DEFAULT_LAB_SETTINGS)).toEqual(labInitialBoard());
  });
});
