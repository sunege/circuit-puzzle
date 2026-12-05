import { describe, expect, it } from 'vitest';
import { addPart, addWire, type BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { LAB_STAGE } from '../stages/lab';
import { labSoundSeries, out1Series, speakerSeries } from './speakerSound';

const EMPTY: BoardState = { parts: [], wires: [] };
const ROWS = LAB_STAGE.board.rows;

/** 信号源(振幅 1 V・100 Hz)の + 側と、地面の線の間にスピーカーを置いた回路。 */
function circuit(speaker: boolean): BoardState {
  let b = addPart(EMPTY, { type: 'acSource', x: 3, y: ROWS - 3, rot: 90, params: { wave: 'sine', amplitude: 1, hz: 100 } }); // pos (3,10) neg (3,12)
  if (speaker) {
    b = addPart(b, { type: 'speaker', x: 6, y: ROWS - 3, rot: 90 }); // (6,10)–(6,12)
    b = addWire(b, { x: 3, y: ROWS - 3 }, { x: 6, y: ROWS - 3 });
  }
  return b;
}

describe('speakerSeries(T208)', () => {
  it('スピーカーの両端の電圧は信号源の波と同じ大きさ', () => {
    const board = circuit(true);
    const s = speakerSeries(board, evaluateBoard(LAB_STAGE, board));
    expect(s).not.toBeNull();
    expect(s!.times.length).toBe(s!.values.length);
    const peak = s!.values.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak).toBeCloseTo(1, 1);
  });
  it('スピーカーがなければ null。測定がなくても null', () => {
    const board = circuit(false);
    expect(speakerSeries(board, evaluateBoard(LAB_STAGE, board))).toBeNull();
    expect(speakerSeries(circuit(true), null)).toBeNull();
  });
});

describe('labSoundSeries(T243)', () => {
  it('スピーカーがなければ、outFallback のときだけ OUT1 の電圧を鳴らす', () => {
    const board = circuit(false);
    const ev = evaluateBoard(LAB_STAGE, board);
    expect(labSoundSeries(board, ev, false)).toBeNull();
    const r = labSoundSeries(board, ev, true);
    expect(r?.source).toBe('out1');
    expect(r!.values.length).toBe(out1Series(ev)!.values.length);
  });
  it('スピーカーがあればスピーカーが先', () => {
    const board = circuit(true);
    const r = labSoundSeries(board, evaluateBoard(LAB_STAGE, board), true);
    expect(r?.source).toBe('speaker');
  });
  it('測定がなければ null', () => {
    expect(labSoundSeries(circuit(false), null, true)).toBeNull();
  });
});
