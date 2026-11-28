import { describe, expect, it } from 'vitest';
import { parseLabFile, stringifyLabFile } from '../game/labFile';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from './evaluate';
import { labStageFor } from './lab';
import { LAB_SAMPLES } from './labSamples';

describe('実験室の見本(T97)', () => {
  it('10 個ある', () => expect(LAB_SAMPLES).toHaveLength(10));
  for (const s of LAB_SAMPLES) {
    describe(s.title, () => {
      it('回路ファイルとして書き出して読み戻せる', () => {
        const r = parseLabFile(stringifyLabFile(s.file));
        expect('error' in r ? r.error : '').toBe('');
        if ('file' in r) expect(r.file).toEqual(s.file);
      });
      it('ショート・警告・spark がなく、測定点の波形が動く(一定でよいものは平均が 0.5 V 以上)', () => {
        const ev = evaluateBoard(labStageFor(s.file.settings), s.file.board);
        expect(ev.issues).toEqual([]);
        const sim = ev.sim;
        if (!sim) throw new Error('シミュレーションできません');
        expect(sim.short).toBeNull();
        expect(sim.spark).toBeNull();
        expect(sim.warnings).toEqual([]);
        expect(ev.probes.length).toBeGreaterThan(0);
        const flat = s.title === '分圧' || s.title === 'LED と電流制限';
        for (const p of ev.probes) {
          const v = readProbe(sim, p);
          const max = Math.max(...v);
          const min = Math.min(...v);
          if (flat) expect(v.reduce((a, c) => a + c, 0) / v.length).toBeGreaterThan(0.5);
          else expect(max - min).toBeGreaterThan(0.1);
        }
      });
    });
  }
});
