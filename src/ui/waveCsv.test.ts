import { describe, expect, it } from 'vitest';
import { csvNumber, waveCsv } from './waveCsv';

describe('waveCsv', () => {
  it('ヘッダーと行数', () => {
    const n = 10001;
    const times = Float64Array.from({ length: n }, (_, i) => i * 2e-4);
    const csv = waveCsv(times, [{ label: 'OUT1', unit: 'V', values: times }, { label: 'OUT2', unit: 'A', values: times }]);
    const lines = csv.trimEnd().split('\n');
    expect(lines[0]).toBe('t [s],OUT1 [V],OUT2 [A]');
    expect(lines).toHaveLength(n + 1);
    expect(lines[1]).toBe('0,0,0');
  });
  it('数値の書式', () => {
    expect(csvNumber(1e-9)).toBe('1e-9');
    expect(csvNumber(1 / 3)).toBe('0.333333');
    expect(csvNumber(-0)).toBe('0');
    expect(csvNumber(4.2400000001)).toBe('4.24');
  });
});
