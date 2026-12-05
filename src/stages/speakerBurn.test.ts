// スピーカーと、オペアンプが焼ける規則(T194)。
import { describe, expect, it } from 'vitest';
import { addPart, addWire, type BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { lessonStages } from '../learn/stages';
import { simulate } from '../sim/transient';
import { BURN_LIMITS, burnText, partHeat, partIdOf } from './burn';
import { evaluateBoard } from './evaluate';
import { allStages, getStage } from './index';
import { validateStage } from './validate';

const EMPTY: BoardState = { parts: [], wires: [] };

function heat(board: BoardState, markers: { label: string; x: number; y: number }[], duration: number, dt: number) {
  const { netlist } = boardToNetlist(board, { markers, probes: [] });
  const sim = simulate(netlist, { duration, dt });
  const speakers = new Set(board.parts.filter((p) => p.type === 'speaker').map((p) => p.id));
  return { sim, ...partHeat(netlist, sim, dt, partIdOf, speakers) };
}

describe('スピーカーが焼ける(T194)', () => {
  it('9 V の電池に直接つなぐと 1 W を超えて焼ける(文の部品名はスピーカー)', () => {
    let b = addPart(EMPTY, { type: 'battery', x: 0, y: 2, rot: 90, value: 9 });
    b = addPart(b, { type: 'speaker', x: 4, y: 2, rot: 90 });
    b = addWire(b, { x: 0, y: 2 }, { x: 4, y: 2 });
    b = addWire(b, { x: 0, y: 4 }, { x: 4, y: 4 });
    const { burned } = heat(b, [{ label: 'GND', x: 0, y: 4 }], 0.5, 1e-3);
    expect(burned).toHaveLength(1);
    expect(burned[0]).toMatchObject({ partId: b.parts[1].id, kind: 'speaker', what: 'power' });
    expect(burnText(burned[0])).toContain('スピーカーが焼けました');
  });
});

/** 試作: マイク ±0.05 V・500 Hz → 非反転 21 倍 → 出力にスピーカーを直接。 */
function amp(speaker: boolean): BoardState {
  let b = addPart(EMPTY, { type: 'acSource', x: 0, y: 6, rot: 90, params: { amplitude: 0.05, hz: 500, wave: 'sine', offset: 0 } }); // pos (0,6) neg (0,8)
  b = addPart(b, { type: 'opamp', x: 4, y: 5 }); // − (4,4)・+ (4,6)・out (7,5)
  b = addPart(b, { type: 'resistor', x: 2, y: 4, rot: 0, value: 1000 }); // (2,4)–(4,4)
  b = addPart(b, { type: 'resistor', x: 5, y: 2, rot: 0, value: 20000 }); // (5,2)–(7,2)
  if (speaker) b = addPart(b, { type: 'speaker', x: 9, y: 5, rot: 90 }); // (9,5)–(9,7)
  b = addWire(b, { x: 0, y: 6 }, { x: 4, y: 6 });
  b = addWire(b, { x: 4, y: 4 }, { x: 4, y: 2 });
  b = addWire(b, { x: 4, y: 2 }, { x: 5, y: 2 });
  b = addWire(b, { x: 7, y: 2 }, { x: 7, y: 5 });
  if (speaker) b = addWire(b, { x: 7, y: 5 }, { x: 9, y: 5 });
  return b;
}

describe('オペアンプの出力電流で焼ける(T194)', () => {
  const markers = [{ label: 'GND', x: 0, y: 8 }, { label: 'GND', x: 2, y: 4 }, { label: 'GND', x: 9, y: 7 }];
  it('出力をスピーカーに直接つなぐと約 82 mA で焼ける。限度は 50 mA', () => {
    expect(BURN_LIMITS.opampOutA).toBe(0.05);
    const { burned, sim } = heat(amp(true), markers, 0.01, 1e-4);
    const op = burned.find((x) => x.kind === 'opamp');
    expect(op).toMatchObject({ what: 'output', limit: 0.05 });
    expect(op?.value).toBeGreaterThan(0.078);
    expect(op?.value).toBeLessThan(0.086);
    expect(burnText(op!)).toBe(`オペアンプの出力に ${Math.round((op?.value ?? 0) * 1000)} mA 流れて焼けました(限度 50 mA)`);
    expect(sim.times.length).toBeGreaterThan(0);
  });

  it('スピーカーなし(出力は帰りの抵抗だけ)なら焼けも熱くもならない', () => {
    const { burned, hot } = heat(amp(false), [markers[0], markers[1]], 0.01, 1e-4);
    expect(burned).toEqual([]);
    expect(hot).toEqual([]);
  });

  it('今の全面と学ぶの単元の面の想定解で、オペアンプは焼けも熱くもならない', () => {
    for (const stage of [...allStages(), ...lessonStages()]) {
      const ev = evaluateBoard(stage, stage.reference);
      expect([...ev.burned, ...ev.hot].filter((x) => x.kind === 'opamp'), `面 ${stage.id}`).toEqual([]);
    }
  }, 30000);
});

describe('音の面の印 sound(T194)', () => {
  const base = JSON.parse(JSON.stringify(getStage(1))) as Record<string, unknown>;
  it('true だけを受け付け、false や文字列は拒む', () => {
    expect(validateStage({ ...base, sound: true }).sound).toBe(true);
    expect(validateStage(base).sound).toBeUndefined();
    expect(() => validateStage({ ...base, sound: false })).toThrow();
    expect(() => validateStage({ ...base, sound: 'yes' })).toThrow();
  });
});
