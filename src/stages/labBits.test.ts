// 信号源のビット列(T391): 起電力・検証・保存・名札・回路のファイル・盤での計算。
import { describe, expect, it } from 'vitest';
import { addPart, setPartParams, terminalPositions, type BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { parseBoard } from '../game/save';
import { readSourceParams, sourceEmf } from '../sim/source';
import { simulate } from '../sim/transient';
import type { SourceParams } from '../sim/types';
import { boardRect, labelSize, layoutAnnotations } from '../ui/board/labels';
import { formatSource, shortSourceTexts } from '../ui/format';
import { DEFAULT_LAB_SETTINGS, labDtFor } from './lab';

const EMPTY: BoardState = { parts: [], wires: [] };
const fail = (path: string, msg: string): never => {
  throw new Error(`${path} ${msg}`);
};
const bits = (s: string, hz: number): SourceParams => ({ wave: 'bits', amplitude: 2.5, offset: 2.5, hz, bits: s });

describe('sourceEmf のビット列', () => {
  it('0〜5 V・0110・2 Hz: t = 0・0.5・1・1.5・2・2.5 s で 0・5・5・0・0・5 V(くり返す)', () => {
    const p = bits('0110', 2);
    const got = [0, 0.5, 1, 1.5, 2, 2.5].map((t) => sourceEmf(p, t));
    [0, 5, 5, 0, 0, 5].forEach((v, i) => expect(got[i]).toBeCloseTo(v, 9));
  });
  it('境目の手前は前のマス', () => {
    expect(sourceEmf(bits('01', 1), 0.999999)).toBeCloseTo(0, 9);
    expect(sourceEmf(bits('01', 1), 1.000001)).toBeCloseTo(5, 9);
  });
  it('足す波は使える', () => {
    const p: SourceParams = { ...bits('11', 1), extra: { amplitude: 1, hz: 10 } };
    expect(sourceEmf(p, 0.025)).toBeCloseTo(5 + 1, 9);
  });
});

describe('readSourceParams の bits', () => {
  const read = (o: Record<string, unknown>): SourceParams => readSourceParams({ amplitude: 1, hz: 1, ...o }, 'p', fail);
  it('正しい並びは通る(2・16 文字)', () => {
    expect(read({ wave: 'bits', bits: '01' }).bits).toBe('01');
    expect(read({ wave: 'bits', bits: '0101010101010101' }).bits).toBe('0101010101010101');
  });
  it('不正: bits なし・1 文字・数字違い・17 文字・文字列でない', () => {
    expect(() => read({ wave: 'bits' })).toThrow('p.bits');
    expect(() => read({ wave: 'bits', bits: '0' })).toThrow('p.bits');
    expect(() => read({ wave: 'bits', bits: '012' })).toThrow('p.bits');
    expect(() => read({ wave: 'bits', bits: '010101010101010101' })).toThrow('p.bits');
    expect(() => read({ wave: 'bits', bits: '01010101010101010' })).toThrow('p.bits');
    expect(() => read({ wave: 'bits', bits: 1 })).toThrow('p.bits');
  });
  it('不正: mod つき', () => {
    expect(() => read({ wave: 'bits', bits: '01', mod: { depth: 0.5, hz: 100 } })).toThrow('p.mod');
  });
  it('bits のない今までの params は結果に bits を持たない', () => {
    expect('bits' in read({ wave: 'square' })).toBe(false);
  });
});

describe('bits の保存・回路のファイル・設定の変更', () => {
  const b = addPart(EMPTY, { type: 'acSource', x: 2, y: 3, rot: 0, params: bits('0110', 2) });
  it('parseBoard を通しても残る', () => {
    expect(parseBoard(JSON.parse(JSON.stringify(b)))?.parts[0].params?.bits).toBe('0110');
  });
  it('parseLabFile を通しても残る', () => {
    const parsed = parseLabFile(stringifyLabFile(toLabFile('列', DEFAULT_LAB_SETTINGS, b)));
    expect('file' in parsed).toBe(true);
    if ('file' in parsed) expect(parsed.file.board.parts[0].params?.bits).toBe('0110');
  });
  it('setPartParams で bits だけ変えると新しい盤面になる', () => {
    const id = b.parts[0].id;
    expect(setPartParams(b, id, bits('0110', 2))).toBe(b);
    const next = setPartParams(b, id, bits('0111', 2));
    expect(next).not.toBe(b);
    expect(next.parts[0].params?.bits).toBe('0111');
  });
});

describe('formatSource のビット列', () => {
  it('並び・1 マスの長さ', () => {
    expect(formatSource(bits('0110', 2))).toBe('ビット列 0〜5 V・0110・1 マス 500 ms');
  });
  it('9 マス以上は「16 マス」', () => {
    expect(formatSource(bits('0101010101010101', 1000))).toBe('ビット列 0〜5 V・16 マス・1 マス 1 ms');
  });
});

describe('ビット列の名札の短い版', () => {
  it('並びと 1 マスの長さ → 4 マスごとに折った版 → 並びだけ。ほかの波にはない', () => {
    expect(shortSourceTexts(bits('0011', 1))).toEqual(['0011\n1 s', '0011']);
    expect(shortSourceTexts(bits('01001100', 2))).toEqual(['01001100\n500 ms', '0100\n1100\n500 ms', '0100\n1100']);
    expect(shortSourceTexts(bits('0101010101010101', 1000))).toEqual(['16 マス\n1 ms', '16\nマス']);
    expect(shortSourceTexts({ wave: 'square', amplitude: 5, hz: 1 })).toEqual([]);
    expect(shortSourceTexts({ amplitude: 5, hz: 1000, extra: bits('0011', 1) })).toEqual(['±5 V・1 kHz\n＋ 0〜5 V・0011', '合成波']);
  });

  // レールの上に d マスおきに n 個並べ、上の端子から配線を引いた盤
  const row = (n: number, d: number, p: SourceParams): BoardState => ({
    parts: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, type: 'acSource' as const, x: 2 + i * d, y: 10, rot: 90 as const, params: p })),
    wires: Array.from({ length: n }, (_, i) => ({ id: `w${i}`, from: { x: 2 + i * d, y: 10 }, to: { x: 2 + i * d, y: 2 + i } })),
  });
  const rail = Array.from({ length: 15 }, (_, x) => ({ label: 'GND', x, y: 12, rail: true as const }));
  const boxes = (b: BoardState): { x0: number; x1: number; y0: number; y1: number }[] =>
    [...layoutAnnotations(b, rail, boardRect(15, 13)).values()].map((a) => {
      if (!a.label) throw new Error('名札がない');
      const { w, h } = labelSize(a.label.text);
      const x0 = a.label.anchor === 'start' ? a.label.x : a.label.anchor === 'end' ? a.label.x - w : a.label.x - w / 2;
      return { x0, x1: x0 + w, y0: a.label.y - h / 2, y1: a.label.y + h / 2 };
    });
  it.each([
    [2, 2, '0011', 1],
    [2, 2, '01001100', 2],
    [2, 2, '0100110001001100', 2],
    [3, 2, '0011', 1],
    [3, 2, '01001100', 2],
    [2, 3, '01001100', 2],
    [2, 5, '01001100', 2],
  ])('%i 個を %i マスおき(%s)に並べても、名札は互いにも、ほかの信号源の丸・配線にも重ならない', (n, d, s, hz) => {
    const r = boxes(row(n, d, bits(s, hz)));
    r.forEach((a, i) => {
      r.forEach((b, j) => {
        if (i < j) expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1).toBe(false);
      });
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const cx = (2 + j * d) * 40;
        expect(a.x0 < cx + 18 && a.x1 > cx - 18 && a.y1 > 0 && a.y0 < 480).toBe(false);
      }
    });
  });
});

describe('盤でのビット列', () => {
  it('信号源を OUT1 につなぐと、0011・1 Hz は 0・0・5・5 V の順で、5 マス目で初めに戻る', () => {
    const board = addPart(EMPTY, { type: 'acSource', x: 4, y: 4, rot: 0, params: bits('0011', 1) });
    const [pos, neg] = terminalPositions(board.parts[0]);
    const markers = [
      { label: 'OUT1', x: pos.x, y: pos.y },
      { label: 'GND', x: neg.x, y: neg.y },
    ];
    const probes = [{ kind: 'voltage' as const, marker: 'OUT1', label: 'OUT1' }];
    const dt = labDtFor(5, board);
    const { netlist, markerNodes } = boardToNetlist(board, { markers, probes, durationS: 5 });
    const sim = simulate(netlist, { duration: 5, dt });
    const out = sim.voltages[markerNodes.OUT1];
    const at = (t: number): number => out[Math.min(out.length - 1, Math.round(t / dt))];
    [0.5, 1.5, 2.5, 3.5, 4.5].forEach((t, i) => expect(at(t)).toBeCloseTo([0, 0, 5, 5, 0][i], 1));
  });
});
