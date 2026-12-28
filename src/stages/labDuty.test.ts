// 信号源のデューティ比(T389): 起電力・検証・保存・名札・計算の刻みと注意・出力から測ったデューティ比。
import { describe, expect, it } from 'vitest';
import { addPart, setPartParams, terminalPositions, type BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { parseBoard } from '../game/save';
import { readSourceParams, sourceEmf } from '../sim/source';
import { simulate } from '../sim/transient';
import type { SourceParams } from '../sim/types';
import { formatSource } from '../ui/format';
import { DEFAULT_LAB_SETTINGS, labCoarseNote, labDtFor } from './lab';

const EMPTY: BoardState = { parts: [], wires: [] };
const fail = (path: string, msg: string): never => {
  throw new Error(`${path} ${msg}`);
};
const square = (hz: number, duty?: number): SourceParams => ({ wave: 'square', amplitude: 2.5, offset: 2.5, hz, ...(duty === undefined ? {} : { duty }) });

/** 信号源 1 つを OUT1 につないだ盤(負側は GND) */
function sourceBoard(params: SourceParams) {
  const b = addPart(EMPTY, { type: 'acSource', x: 4, y: 4, rot: 0, params });
  const [pos, neg] = terminalPositions(b.parts[0]);
  const markers = [
    { label: 'OUT1', x: pos.x, y: pos.y },
    { label: 'GND', x: neg.x, y: neg.y },
  ];
  const probes = [{ kind: 'voltage' as const, marker: 'OUT1', label: 'OUT1' }];
  return { board: b, markers, probes };
}

describe('sourceEmf のデューティ比', () => {
  it('0〜5 V・1 Hz・25%: t = 0・0.2・0.25・0.3・0.99・1 s で 5・5・0・0・0・5 V', () => {
    const p = square(1, 0.25);
    const got = [0, 0.2, 0.25, 0.3, 0.99, 1].map((t) => sourceEmf(p, t));
    [5, 5, 0, 0, 0, 5].forEach((v, i) => expect(got[i]).toBeCloseTo(v, 9));
  });
  it('duty を省くと 50%', () => {
    expect(sourceEmf(square(1), 0.49)).toBeCloseTo(5, 9);
    expect(sourceEmf(square(1), 0.51)).toBeCloseTo(0, 9);
  });
});

describe('readSourceParams の duty', () => {
  it('0 と 1 は不正、間は通す', () => {
    expect(() => readSourceParams({ amplitude: 1, hz: 1, wave: 'square', duty: 0 }, 'p', fail)).toThrow('p.duty');
    expect(() => readSourceParams({ amplitude: 1, hz: 1, wave: 'square', duty: 1 }, 'p', fail)).toThrow('p.duty');
    expect(() => readSourceParams({ amplitude: 1, hz: 1, wave: 'square', duty: NaN }, 'p', fail)).toThrow('p.duty');
    expect(readSourceParams({ amplitude: 1, hz: 1, wave: 'square', duty: 0.25 }, 'p', fail).duty).toBe(0.25);
  });
  it('duty のない今までの params は結果に duty を持たない', () => {
    expect('duty' in readSourceParams({ amplitude: 1, hz: 1, wave: 'square' }, 'p', fail)).toBe(false);
  });
});

describe('duty の保存・回路のファイル・設定の変更', () => {
  const b = addPart(EMPTY, { type: 'acSource', x: 2, y: 3, rot: 0, params: square(1000, 0.25) });
  it('parseBoard を通しても残る', () => {
    expect(parseBoard(JSON.parse(JSON.stringify(b)))?.parts[0].params?.duty).toBe(0.25);
  });
  it('parseLabFile を通しても残る', () => {
    const parsed = parseLabFile(stringifyLabFile(toLabFile('パルス', DEFAULT_LAB_SETTINGS, b)));
    expect('file' in parsed).toBe(true);
    if ('file' in parsed) expect(parsed.file.board.parts[0].params?.duty).toBe(0.25);
  });
  it('setPartParams で duty だけ変えると新しい盤面になる', () => {
    const id = b.parts[0].id;
    expect(setPartParams(b, id, square(1000, 0.25))).toBe(b);
    const next = setPartParams(b, id, square(1000, 0.5));
    expect(next).not.toBe(b);
    expect(next.parts[0].params?.duty).toBe(0.5);
  });
});

describe('formatSource のデューティ比', () => {
  it('50% 以外は末尾に「・25%」、50% は書かない', () => {
    expect(formatSource(square(1000, 0.25))).toBe('方形波 0〜5 V・1 kHz・25%');
    expect(formatSource(square(1, 0.5))).toBe('方形波 0〜5 V・1 Hz');
  });
});

describe('刻みと注意・出力から測ったデューティ比', () => {
  const cases: [number, number, number, number, number, string | null][] = [
    // 観測 [s], Hz, duty, 刻み [s], 実際のデューティ比, 注意の「狭いほうの点数」
    [2, 1, 0.33, 2e-4, 0.33, null],
    [2, 100, 0.33, 5e-5, 0.33, null],
    [2, 100, 0.01, 2e-5, 0.01, '5.0'],
    [2, 1000, 0.25, 2e-5, 0.26, null],
    [2, 1000, 0.05, 2e-5, 0.06, '2.5'],
    [2, 5000, 0.33, 2e-5, 0.4, '3.3'],
    [0.1, 1000, 0.05, 2.5e-6, 0.05, null],
    [0.1, 10000, 0.33, 1e-6, 0.33, null],
    [0.01, 100000, 0.25, 1e-7, 0.25, null],
  ];
  for (const [dur, hz, duty, dt, actual, points] of cases) {
    it(`${dur} s・${hz} Hz・${duty * 100}%`, () => {
      const { board, markers, probes } = sourceBoard(square(hz, duty));
      const got = labDtFor(dur, board);
      expect(got / dt).toBeCloseTo(1, 6);
      const note = labCoarseNote(dur, board);
      if (points === null) expect(note).toBeNull();
      else {
        expect(note).toContain(`狭いほうが ${points} 点`);
        expect(note).toContain('方形波の幅を細かく計算しきれません');
      }
      const { netlist, markerNodes } = boardToNetlist(board, { markers, probes, durationS: dur });
      const sim = simulate(netlist, { duration: dur, dt: got });
      const out = sim.voltages[markerNodes.OUT1];
      const mean = out.reduce((a, v) => a + v, 0) / out.length / 5;
      expect(Math.abs(mean - actual)).toBeLessThan(0.0015);
    });
  }

  it('50% の方形波・duty なし・正弦波は今までの刻み(1 周期 40 点)', () => {
    for (const p of [square(1000), square(1000, 0.5), { amplitude: 5, hz: 1000 }]) {
      const { board } = sourceBoard(p);
      expect(labDtFor(0.5, board)).toBeCloseTo(1 / 40000, 12);
    }
  });
  it('信号源が 2 つなら一番狭いものを注意に出す', () => {
    let { board } = sourceBoard(square(1000, 0.25));
    board = addPart(board, { type: 'acSource', x: 4, y: 9, rot: 0, params: square(1000, 0.05) });
    expect(labCoarseNote(2, board)).toContain('狭いほうが 2.5 点');
  });
});
