import { describe, expect, it } from 'vitest';
import type { BoardState, PlacedPart, Wire } from '../../board/model';
import { DEFAULT_KEYBOARD_PARAMS } from '../../board/keyboard';
import { DEFAULT_LAB_SETTINGS, labStageFor } from '../../stages/lab';
import { buildLive } from './liveBuild';
import { createLiveEngine } from './liveEngine';

const stage = labStageFor(DEFAULT_LAB_SETTINGS); // 15 × 13・GND は y = 12・OUT1 は (12, 3)
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const kb: PlacedPart = { id: 'kb', type: 'keyboard', x: 2, y: 3, rot: 0, params: { ...DEFAULT_KEYBOARD_PARAMS, wave: 'square', hz: 1000 } }; // com (2,3)・out (5,2)・gate (5,4)
const speaker: PlacedPart = { id: 'sp', type: 'speaker', x: 6, y: 5, rot: 0 }; // a (6,5)・b (8,5)
const ground = w('g', [2, 3], [2, 12]);
/** 鍵盤の音を直接 OUT1(12, 3)へ */
const toOut1: BoardState = { parts: [kb], wires: [ground, w('a', [5, 2], [12, 2]), w('b', [12, 2], [12, 3])] };
/** 鍵盤の音 → スピーカー → ⏚ */
const toSpeaker: BoardState = { parts: [kb, speaker], wires: [ground, w('a', [5, 2], [6, 2]), w('b', [6, 2], [6, 5]), w('c', [8, 5], [8, 12])] };

const peak = (s: Float32Array): number => Math.max(...Array.from(s, Math.abs));

describe('buildLive', () => {
  it('測定点 1(OUT1)を物差し 5 V で鳴らす: 鍵盤の音 ±5 V が約 0.8', () => {
    const built = buildLive(toOut1, stage);
    if (typeof built === 'string') throw new Error(built);
    expect(built.tap.fullScaleV).toBe(5);
    expect(built.tap.b).toBe(0);
    const eng = createLiveEngine({ netlist: built.netlist, tap: built.tap, sampleRate: 48000 });
    const s = eng.render(4800).subarray(4320);
    expect(peak(s)).toBeGreaterThan(0.78);
    expect(peak(s)).toBeLessThan(0.84);
  });

  it('スピーカーがあればそちらが先(物差し 2.5 V)', () => {
    const built = buildLive(toSpeaker, stage);
    if (typeof built === 'string') throw new Error(built);
    expect(built.tap.fullScaleV).toBe(2.5);
    expect(built.tap.a).not.toBe(built.tap.b); // 2 端子の差
    const eng = createLiveEngine({ netlist: built.netlist, tap: built.tap, sampleRate: 48000 });
    expect(peak(eng.render(4800).subarray(4320))).toBe(1); // 約 5 V ÷ 2.5 V × 0.8 は ±1 で切れる
  });

  it('スピーカーも測定点 1(OUT1)もなければ noTap(OUT1 を消した盤)', () => {
    expect(buildLive({ ...toOut1, markerOff: ['OUT1'] }, stage)).toBe('noTap');
  });

  it('盤に誤りがあれば invalid', () => {
    expect(buildLive({ parts: [{ ...kb, x: 99 }], wires: [] }, stage)).toBe('invalid');
  });

  it('値だけの変更は update が kept、盤を変えると restarted', () => {
    const a = buildLive(toSpeaker, stage);
    const b = buildLive({ ...toSpeaker, wires: [...toSpeaker.wires, w('e', [5, 4], [5, 12])] }, stage);
    if (typeof a === 'string' || typeof b === 'string') throw new Error('build');
    const eng = createLiveEngine({ netlist: a.netlist, tap: a.tap, sampleRate: 48000 });
    expect(eng.update(a.netlist, a.tap)).toBe('kept');
    expect(eng.update(b.netlist, b.tap)).toBe('restarted');
  });
});
