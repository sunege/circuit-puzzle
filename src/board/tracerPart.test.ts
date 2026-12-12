// カーブトレーサーの部品(T292): 端子・置ける数・ネットリスト・評価(I-V の線・焼ける)・設定の保存と読み込み。
import { describe, expect, it } from 'vitest';
import { PART_DEBUT_STAGE, PRICES } from '../game/economy';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { decodeLabShare, encodeLabShare } from '../game/labShare';
import { createInitialSave } from '../game/progress';
import { parseBoard } from '../game/save';
import { evaluateBoard } from '../stages/evaluate';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE } from '../stages/lab';
import { getStage } from '../stages';
import { typeLimitOf } from '../stages/types';
import { partLabelText } from '../ui/board/labels';
import { copySelection } from '../ui/board/clipboard';
import { placeCheck, trayTypes } from '../ui/placement';
import { CATALOG, LAB_ONLY_TYPES } from './catalog';
import { addPart, addWire, bodyPositions, terminalPositions } from './model';
import type { BoardState, PartType } from './model';
import { boardToNetlist } from './netlist';
import { DEFAULT_TRACER_PARAMS, readTracerParams, setPartTracer } from './tracer';
import { partTerminalCurrents } from './wireFlow';

const EMPTY: BoardState = { parts: [], wires: [] };
const pts = (ps: { x: number; y: number }[]): string[] => ps.map((p) => `${p.x},${p.y}`);
const GND_Y = LAB_STAGE.ground.y;

/** トレーサー (4,3): − (4,3)・+ (7,2)・B (7,4)。+ に素子を置き、素子のもう片方を GND の行へ配線する */
function tracerWith(type: PartType, opts: { tracer?: { mode: 'two' | 'npn'; ohms: 100 | 1000 }; comToGnd?: boolean; zener?: boolean } = {}): BoardState {
  let b = addPart(EMPTY, { type: 'tracer', x: 4, y: 3, tracer: opts.tracer ?? { ...DEFAULT_TRACER_PARAMS } });
  b = addPart(b, { type, x: 7, y: 2, ...(opts.zener ? { value: 5.1 } : {}) }); // anode (7,2)・cathode (9,2)
  b = addWire(b, { x: 9, y: 2 }, { x: 9, y: GND_Y });
  if (opts.comToGnd) b = addWire(b, { x: 4, y: 3 }, { x: 4, y: GND_Y });
  return b;
}

describe('カーブトレーサーの形(T292)', () => {
  it('端子は com (0,0)・plus (3,−1)・step (3,1)、本体は鍵盤と同じ 4 点', () => {
    const b = addPart(EMPTY, { type: 'tracer', x: 4, y: 5 });
    const part = b.parts[0];
    expect(CATALOG.tracer).toMatchObject({ label: 'カーブトレーサー', valueKind: null, placeable: false });
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['com', 'plus', 'step']);
    expect(pts(terminalPositions(part))).toEqual(['4,5', '7,4', '7,6']);
    const kb = addPart(EMPTY, { type: 'keyboard', x: 4, y: 5 }).parts[0];
    expect(pts(bodyPositions(part))).toEqual(pts(bodyPositions(kb)));
  });

  it('設定の既定は 2 端子・1 kΩ。名前札は「トレーサー 2 端子」「トレーサー トランジスタ」', () => {
    expect(DEFAULT_TRACER_PARAMS).toEqual({ mode: 'two', ohms: 1000 });
    const two = addPart(EMPTY, { type: 'tracer', x: 4, y: 3, tracer: { mode: 'two', ohms: 1000 } }).parts[0];
    const npn = addPart(EMPTY, { type: 'tracer', x: 4, y: 3, tracer: { mode: 'npn', ohms: 100 } }).parts[0];
    expect(partLabelText(two)).toBe('トレーサー 2 端子');
    expect(partLabelText(npn)).toBe('トレーサー トランジスタ');
  });

  it('setPartTracer: 設定を変える。同じ値・トレーサー以外は元の盤面', () => {
    const b = addPart(EMPTY, { type: 'tracer', x: 4, y: 3, tracer: { ...DEFAULT_TRACER_PARAMS } });
    const id = b.parts[0].id;
    expect(setPartTracer(b, id, { ...DEFAULT_TRACER_PARAMS })).toBe(b);
    const next = setPartTracer(b, id, { mode: 'npn', ohms: 100 });
    expect(next.parts[0].tracer).toEqual({ mode: 'npn', ohms: 100 });
    const r = addPart(EMPTY, { type: 'resistor', x: 1, y: 1, value: 100 });
    expect(setPartTracer(r, r.parts[0].id, { mode: 'npn', ohms: 100 })).toBe(r);
  });
});

describe('カーブトレーサーを置ける場所(T292)', () => {
  it('実験室のトレイに出て 1 個だけ置ける。置くと既定の設定が付く', () => {
    expect(LAB_ONLY_TYPES).toContain('tracer');
    expect(typeLimitOf(LAB_STAGE, 'tracer')).toBe(1);
    expect(trayTypes(LAB_STAGE)).toContain('tracer');
    expect(trayTypes(LAB_STAGE, createInitialSave())).not.toContain('tracer'); // キットを持っているときだけ(T295。tracerKit.test.ts)
    const r = placeCheck(EMPTY, LAB_STAGE, 'tracer', 4, 3);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.board.parts[0].tracer).toEqual({ mode: 'two', ohms: 1000 });
    expect(placeCheck(r.board, LAB_STAGE, 'tracer', 4, 9).ok).toBe(false); // 2 個目は置けない
  });

  it('パズルの面・自由な面のトレイには出ず、置けない', () => {
    for (const id of [8, 40, 80, 109]) {
      const stage = getStage(id);
      expect(typeLimitOf(stage, 'tracer'), `面 id ${id}`).toBe(0);
      expect(trayTypes(stage), `面 id ${id}`).not.toContain('tracer');
      expect(placeCheck(EMPTY, stage, 'tracer', 4, 3).ok).toBe(false);
    }
  });

  it('値段も初登場の面もない(ショップに並ばない)', () => {
    expect('tracer' in PRICES).toBe(false);
    expect('tracer' in PART_DEBUT_STAGE).toBe(false);
  });
});

describe('カーブトレーサーのネットリスト(T292)', () => {
  it('素子は { kind: tracer, plus, step, mode, ohms, durationS }。観測時間がなければ 2 s', () => {
    const b = tracerWith('diode', { tracer: { mode: 'npn', ohms: 100 } });
    const gnd = Array.from({ length: 15 }, (_, x) => ({ label: 'GND', x, y: GND_Y }));
    const withDur = boardToNetlist(b, { markers: gnd, probes: [], durationS: 0.5 }).netlist.elements.find((e) => e.kind === 'tracer');
    expect(withDur).toMatchObject({ kind: 'tracer', mode: 'npn', ohms: 100, durationS: 0.5 });
    const without = boardToNetlist(b, { markers: gnd, probes: [] }).netlist.elements.find((e) => e.kind === 'tracer');
    expect(without).toMatchObject({ durationS: 2 });
  });

  it('− の端子の格子点は GND と同じ節点 0(つながなくてよい)', () => {
    const b = tracerWith('diode');
    const gnd = Array.from({ length: 15 }, (_, x) => ({ label: 'GND', x, y: GND_Y }));
    const r = boardToNetlist(b, { markers: gnd, probes: [] });
    expect(r.pointNodes['4,3']).toBe(0);
    const tr = r.netlist.elements.find((e) => e.kind === 'tracer');
    expect(tr && tr.kind === 'tracer' && tr.plus).not.toBe(0);
  });

  it('配線ごとの電流: + から流れ出る向きの逆が + の線に入り、− からは同じ量が戻る', () => {
    const part = addPart(EMPTY, { type: 'tracer', x: 4, y: 3 }).parts[0];
    const sim = { times: new Float64Array([0]), voltages: [], currents: { [`${part.id}:i`]: new Float64Array([0.004]) } };
    expect(partTerminalCurrents(part, sim as never, 0)).toEqual([0.004, -0.004, 0]);
  });
});

describe('カーブトレーサーの評価(T292)', () => {
  const stage2s = LAB_STAGE; // 観測時間 2 s
  const at = (t: number, curve: { v: Float64Array; i: Float64Array }, times: Float64Array): { v: number; i: number } => {
    let best = 0;
    for (let n = 0; n < times.length; n++) if (Math.abs(times[n] - t) < Math.abs(times[best] - t)) best = n;
    return { v: curve.v[best], i: curve.i[best] };
  };

  it('2 端子・1 kΩ・ダイオード: ivCurves が 1 本で、t = 0.5 に v = 0.79208 V・i = 9.2079 mA(− をつながなくても、GND につないでも同じ)', () => {
    for (const comToGnd of [false, true]) {
      const ev = evaluateBoard(stage2s, tracerWith('diode', { comToGnd }));
      expect(ev.issues).toEqual([]);
      expect(ev.ivCurves).not.toBeNull();
      expect(ev.ivCurves).toHaveLength(1);
      const curve = (ev.ivCurves ?? [])[0];
      const p = at(0.5, curve, ev.sim?.times ?? new Float64Array()); // 2 端子は 1 本なので、点の並びは時刻の並びと同じ
      expect(p.v).toBeCloseTo(0.79208, 3);
      expect(p.i * 1e3).toBeCloseTo(9.2079, 2);
    }
  });

  it('トランジスタの設定では線が 5 本', () => {
    const ev = evaluateBoard(stage2s, tracerWith('diode', { tracer: { mode: 'npn', ohms: 1000 } }));
    expect(ev.ivCurves).toHaveLength(5);
  });

  it('直列 100 Ω の LED は焼ける。1 kΩ では焼けない', () => {
    const hot = evaluateBoard(stage2s, tracerWith('led', { tracer: { mode: 'two', ohms: 100 } }));
    expect(hot.burned.map((b) => b.partId)).toContain('p2');
    const ok = evaluateBoard(stage2s, tracerWith('led', { tracer: { mode: 'two', ohms: 1000 } }));
    expect(ok.burned).toEqual([]);
  });

  it('トレーサーがない盤は ivCurves が null', () => {
    const b = addPart(EMPTY, { type: 'resistor', x: 7, y: 2, value: 1000 });
    expect(evaluateBoard(stage2s, b).ivCurves).toBeNull();
  });

  it('検証エラーがある盤は ivCurves が null(2 個目のトレーサー)', () => {
    let b = addPart(EMPTY, { type: 'tracer', x: 4, y: 3 });
    b = addPart(b, { type: 'tracer', x: 4, y: 8 });
    const ev = evaluateBoard(stage2s, b);
    expect(ev.issues.length).toBeGreaterThan(0);
    expect(ev.ivCurves).toBeNull();
  });
});

describe('カーブトレーサーの設定の保存(T292)', () => {
  const board = addPart(EMPTY, { type: 'tracer', x: 2, y: 3, rot: 90, tracer: { mode: 'npn', ohms: 100 } });

  it('セーブ(parseBoard)を通しても残る。壊れた値は既定に直る', () => {
    expect(parseBoard(JSON.parse(JSON.stringify(board)))).toEqual(board);
    const broken = JSON.parse(JSON.stringify(board));
    broken.parts[0].tracer = { mode: 'two', ohms: 5 };
    expect(parseBoard(broken)?.parts[0].tracer).toEqual({ mode: 'two', ohms: 1000 });
    broken.parts[0].tracer = 'x';
    expect(parseBoard(broken)?.parts[0].tracer).toEqual(DEFAULT_TRACER_PARAMS);
    expect(readTracerParams({ mode: 'npn', ohms: 100 })).toEqual({ mode: 'npn', ohms: 100 });
  });

  it('回路のファイルを通しても残る', () => {
    const parsed = parseLabFile(stringifyLabFile(toLabFile('トレーサー', DEFAULT_LAB_SETTINGS, board)));
    expect('file' in parsed).toBe(true);
    if (!('file' in parsed)) return;
    expect(parsed.file.board.parts[0]).toMatchObject({ type: 'tracer', rot: 90, tracer: { mode: 'npn', ohms: 100 } });
  });

  it('共有の URL を通しても残る', async () => {
    const encoded = await encodeLabShare(toLabFile('トレーサー', DEFAULT_LAB_SETTINGS, board));
    const r = await decodeLabShare(encoded);
    expect('file' in r).toBe(true);
    if (!('file' in r)) return;
    expect(r.file.board.parts[0].tracer).toEqual({ mode: 'npn', ohms: 100 });
  });

  it('コピーしても残る', () => {
    const clip = copySelection(board, { parts: [board.parts[0].id], wires: [] } as never);
    expect(clip?.parts[0].tracer).toEqual({ mode: 'npn', ohms: 100 });
  });
});
