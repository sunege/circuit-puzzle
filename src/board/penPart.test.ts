// お絵かきペンの部品(T297): 端子・置ける数・ネットリスト・評価(絵)・設定の保存と読み込み。
import { describe, expect, it } from 'vitest';
import { PART_DEBUT_STAGE, PRICES } from '../game/economy';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { decodeLabShare, encodeLabShare } from '../game/labShare';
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
import type { BoardState } from './model';
import { boardToNetlist } from './netlist';
import { DEFAULT_PEN_PARAMS, PEN_PRESETS, readPenParams, setPartPen } from './pen';
import { partTerminalCurrents } from './wireFlow';

const EMPTY: BoardState = { parts: [], wires: [] };
const pts = (ps: { x: number; y: number }[]): string[] => ps.map((p) => `${p.x},${p.y}`);
const GND_Y = LAB_STAGE.ground.y;
const OUT1 = LAB_STAGE.markers.find((m) => m.label === 'OUT1') ?? { x: 0, y: 0 };
const OUT2 = LAB_STAGE.markers.find((m) => m.label === 'OUT2') ?? { x: 0, y: 0 };

/** ペン (4,8): − (4,8)・X (7,7)・Y (7,9)。X を OUT1、Y を OUT2 へ配線する */
function penBoard(opts: { comToGnd?: boolean; pen?: { points: [number, number][]; loops: 1 | 2 | 4 | 8 } } = {}): BoardState {
  let b = addPart(EMPTY, { type: 'pen', x: 4, y: 8, pen: opts.pen ?? DEFAULT_PEN_PARAMS });
  b = addWire(b, { x: 7, y: 7 }, { x: OUT1.x, y: OUT1.y });
  b = addWire(b, { x: 7, y: 9 }, { x: OUT2.x, y: OUT2.y });
  if (opts.comToGnd) b = addWire(b, { x: 4, y: 8 }, { x: 4, y: GND_Y });
  return b;
}

describe('お絵かきペンの形(T297)', () => {
  it('端子は com (0,0)・x (3,−1)・y (3,1)、本体はトレーサーと同じ 4 点', () => {
    const b = addPart(EMPTY, { type: 'pen', x: 4, y: 5 });
    const part = b.parts[0];
    expect(CATALOG.pen).toMatchObject({ label: 'お絵かきペン', valueKind: null, placeable: false });
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['com', 'x', 'y']);
    expect(pts(terminalPositions(part))).toEqual(['4,5', '7,4', '7,6']);
    const tr = addPart(EMPTY, { type: 'tracer', x: 4, y: 5 }).parts[0];
    expect(pts(bodyPositions(part))).toEqual(pts(bodyPositions(tr)));
  });

  it('既定は星・4 周。名前札は「ペン 4 周」', () => {
    expect(DEFAULT_PEN_PARAMS).toEqual({ points: PEN_PRESETS[0].points, loops: 4 });
    expect(PEN_PRESETS[0].name).toBe('星');
    expect(partLabelText(addPart(EMPTY, { type: 'pen', x: 4, y: 3 }).parts[0])).toBe('ペン 4 周');
    expect(partLabelText(addPart(EMPTY, { type: 'pen', x: 4, y: 3, pen: { points: [], loops: 8 } }).parts[0])).toBe('ペン 8 周');
  });

  it('見本は 8 つで、どれも 40 点以下・−5〜5 の整数', () => {
    expect(PEN_PRESETS).toHaveLength(8);
    expect(PEN_PRESETS.map((p) => p.name)).toEqual(['星', '家', 'ハート', '円', '四角', '旗', '魚', '矢印']);
    for (const p of PEN_PRESETS) {
      expect(p.points.length, p.name).toBeLessThanOrEqual(40);
      expect(p.points.length, p.name).toBeGreaterThan(0);
      for (const [x, y] of p.points) {
        expect(Number.isInteger(x) && Math.abs(x) <= 5, p.name).toBe(true);
        expect(Number.isInteger(y) && Math.abs(y) <= 5, p.name).toBe(true);
      }
    }
  });

  it('setPartPen: 絵・周を変える。同じ値・ペン以外は元の盤面', () => {
    const b = addPart(EMPTY, { type: 'pen', x: 4, y: 3, pen: DEFAULT_PEN_PARAMS });
    const id = b.parts[0].id;
    expect(setPartPen(b, id, { points: DEFAULT_PEN_PARAMS.points.map(([x, y]) => [x, y]), loops: 4 })).toBe(b);
    const next = setPartPen(b, id, { points: [[1, 1], [2, 2]], loops: 8 });
    expect(next.parts[0].pen).toEqual({ points: [[1, 1], [2, 2]], loops: 8 });
    expect(b.parts[0].pen).toEqual(DEFAULT_PEN_PARAMS); // 元は変えない
    const r = addPart(EMPTY, { type: 'resistor', x: 1, y: 1, value: 100 });
    expect(setPartPen(r, r.parts[0].id, { points: [], loops: 2 })).toBe(r);
  });
});

describe('お絵かきペンを置ける場所(T297)', () => {
  it('実験室のトレイに出て 1 個だけ置ける。置くと既定の絵が付く', () => {
    expect(LAB_ONLY_TYPES).toContain('pen');
    expect(typeLimitOf(LAB_STAGE, 'pen')).toBe(1);
    expect(trayTypes(LAB_STAGE)).toContain('pen');
    const r = placeCheck(EMPTY, LAB_STAGE, 'pen', 4, 3);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.board.parts[0].pen).toEqual(DEFAULT_PEN_PARAMS);
    expect(placeCheck(r.board, LAB_STAGE, 'pen', 4, 9).ok).toBe(false); // 2 個目は置けない
  });

  it('パズルの面・自由な面のトレイには出ず、置けない', () => {
    for (const id of [8, 40, 80, 109]) {
      const stage = getStage(id);
      expect(typeLimitOf(stage, 'pen'), `面 id ${id}`).toBe(0);
      expect(trayTypes(stage), `面 id ${id}`).not.toContain('pen');
      expect(placeCheck(EMPTY, stage, 'pen', 4, 3).ok).toBe(false);
    }
  });

  it('値段も初登場の面もない(ショップに並ばない)', () => {
    expect('pen' in PRICES).toBe(false);
    expect('pen' in PART_DEBUT_STAGE).toBe(false);
  });
});

describe('お絵かきペンのネットリスト(T297)', () => {
  const gnd = Array.from({ length: 15 }, (_, x) => ({ label: 'GND', x, y: GND_Y }));

  it('素子は { kind: pen, x, y, points, loops, durationS }。観測時間がなければ 2 s', () => {
    const b = penBoard({ pen: { points: [[1, 2], [3, 4]], loops: 8 } });
    const withDur = boardToNetlist(b, { markers: gnd, probes: [], durationS: 0.5 }).netlist.elements.find((e) => e.kind === 'pen');
    expect(withDur).toMatchObject({ kind: 'pen', points: [[1, 2], [3, 4]], loops: 8, durationS: 0.5 });
    const without = boardToNetlist(b, { markers: gnd, probes: [] }).netlist.elements.find((e) => e.kind === 'pen');
    expect(without).toMatchObject({ durationS: 2 });
  });

  it('− の端子の格子点は GND と同じ節点 0(つながなくてよい)', () => {
    const r = boardToNetlist(penBoard(), { markers: gnd, probes: [] });
    expect(r.pointNodes['4,8']).toBe(0);
    const pen = r.netlist.elements.find((e) => e.kind === 'pen');
    expect(pen && pen.kind === 'pen' && pen.x).not.toBe(0);
    expect(pen && pen.kind === 'pen' && pen.y).not.toBe(pen && pen.kind === 'pen' && pen.x);
  });

  it('配線ごとの電流: X・Y から流れ出る向きの逆が線に入り、− からは和が戻る', () => {
    const part = addPart(EMPTY, { type: 'pen', x: 4, y: 3 }).parts[0];
    const sim = { times: new Float64Array([0]), voltages: [], currents: { [`${part.id}:x`]: new Float64Array([0.004]), [`${part.id}:y`]: new Float64Array([-0.001]) } };
    expect(partTerminalCurrents(part, sim as never, 0)).toEqual([0.003, -0.004, 0.001]);
  });
});

describe('お絵かきペンの評価(T297)', () => {
  const at = (t: number, ev: ReturnType<typeof evaluateBoard>, k: number): number => {
    const times = ev.sim?.times ?? new Float64Array();
    let best = 0;
    for (let n = 0; n < times.length; n++) if (Math.abs(times[n] - t) < Math.abs(times[best] - t)) best = n;
    return ev.sim?.voltages[ev.probes[k].kind === 'voltage' ? ev.probes[k].node : 0][best] ?? NaN;
  };

  it('星・4 周: t = 1.625 で OUT1 = 0.7947・OUT2 = −2.3460(− をつながなくても、GND につないでも同じ)。penPicture は星の 5 点', () => {
    for (const comToGnd of [false, true]) {
      const ev = evaluateBoard(LAB_STAGE, penBoard({ comToGnd }));
      expect(ev.issues).toEqual([]);
      expect(at(1.625, ev, 0)).toBeCloseTo(0.7947, 3);
      expect(at(1.625, ev, 1)).toBeCloseTo(-2.346, 3);
      expect(ev.penPicture).toEqual(PEN_PRESETS[0].points);
      expect(ev.penPicture).toHaveLength(5);
    }
  });

  it('ペンのない盤は penPicture が null', () => {
    const b = addPart(EMPTY, { type: 'resistor', x: 7, y: 2, value: 1000 });
    expect(evaluateBoard(LAB_STAGE, b).penPicture).toBeNull();
  });

  it('検証エラーがある盤は penPicture が null(2 個目のペン)', () => {
    let b = addPart(EMPTY, { type: 'pen', x: 4, y: 3 });
    b = addPart(b, { type: 'pen', x: 4, y: 8 });
    const ev = evaluateBoard(LAB_STAGE, b);
    expect(ev.issues.length).toBeGreaterThan(0);
    expect(ev.penPicture).toBeNull();
  });
});

describe('お絵かきペンの設定の保存(T297)', () => {
  const pen = { points: [[1, 2], [-3, 4], [5, -5]] as [number, number][], loops: 8 as const };
  const board = addPart(EMPTY, { type: 'pen', x: 2, y: 3, rot: 90, pen });

  it('セーブ(parseBoard)を通しても残る', () => {
    expect(parseBoard(JSON.parse(JSON.stringify(board)))).toEqual(board);
  });

  it('壊れた値は直る: 点 (6,0) を含む → 既定の絵、loops: 3 → 4、41 点は 40 点', () => {
    const broken = JSON.parse(JSON.stringify(board));
    broken.parts[0].pen = { points: [[0, 0], [6, 0]], loops: 3 };
    expect(parseBoard(broken)?.parts[0].pen).toEqual(DEFAULT_PEN_PARAMS);
    broken.parts[0].pen = 'x';
    expect(parseBoard(broken)?.parts[0].pen).toEqual(DEFAULT_PEN_PARAMS);
    const many = Array.from({ length: 41 }, (_, k) => [k % 5, 1]);
    broken.parts[0].pen = { points: many, loops: 2 };
    expect(parseBoard(broken)?.parts[0].pen).toEqual({ points: many.slice(0, 40), loops: 2 });
    expect(readPenParams({ points: [[1.5, 0]], loops: 1 }).points).toEqual(DEFAULT_PEN_PARAMS.points);
    expect(readPenParams({ points: [], loops: 1 })).toEqual({ points: [], loops: 1 });
  });

  it('回路のファイルを通しても残る', () => {
    const parsed = parseLabFile(stringifyLabFile(toLabFile('ペン', DEFAULT_LAB_SETTINGS, board)));
    expect('file' in parsed).toBe(true);
    if (!('file' in parsed)) return;
    expect(parsed.file.board.parts[0]).toMatchObject({ type: 'pen', rot: 90, pen });
  });

  it('共有の URL を通しても残る', async () => {
    const encoded = await encodeLabShare(toLabFile('ペン', DEFAULT_LAB_SETTINGS, board));
    const r = await decodeLabShare(encoded);
    expect('file' in r).toBe(true);
    if (!('file' in r)) return;
    expect(r.file.board.parts[0].pen).toEqual(pen);
  });

  it('コピーしても残る', () => {
    const clip = copySelection(board, { parts: [board.parts[0].id], wires: [] } as never);
    expect(clip?.parts[0].pen).toEqual(pen);
  });
});
