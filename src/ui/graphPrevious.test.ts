import { describe, expect, it } from 'vitest';
import type { Evaluation } from '../stages/evaluate';
import { splitOutputs } from './graphPrevious';

const b = { tag: 'b' } as unknown as Evaluation;

describe('splitOutputs(T226)', () => {
  it('測定中・測った直後: あなたの出力 = 今回、直前の出力は出さない', () => {
    expect(splitOutputs({ legacy: false, trace: 'solid', measured: b })).toEqual({ main: b, prev: null });
    expect(splitOutputs({ legacy: false, trace: 'reserve', measured: b })).toEqual({ main: b, prev: null });
  });
  it('盤を変えたあと: あなたの出力は出さず、今回の測定が直前の出力', () => {
    expect(splitOutputs({ legacy: false, trace: 'ghost', measured: b })).toEqual({ main: null, prev: b });
  });
  it('測定がなければどちらもなし', () => {
    expect(splitOutputs({ legacy: false, trace: 'solid', measured: null })).toEqual({ main: null, prev: null });
    expect(splitOutputs({ legacy: false, trace: 'ghost', measured: null })).toEqual({ main: null, prev: null });
  });
  it('実験室・単元の凡例(legacy)は今のまま', () => {
    expect(splitOutputs({ legacy: true, trace: 'ghost', measured: b })).toEqual({ main: b, prev: null });
  });
});
