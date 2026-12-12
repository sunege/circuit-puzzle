// シンセのキットの完成品の回路 3 つ(T286): その場で鳴らす速さ。
// *.speed.test.ts は、ほかのテストが終わってから 1 本だけで流れる(vite.config.ts の speed プロジェクト)。
import { describe, expect, it } from 'vitest';
import { buildLive } from '../ui/live/liveBuild';
import { createLiveEngine } from '../ui/live/liveEngine';
import { labStageFor } from './lab';
import { KIT_SAMPLES } from './kitSamples';

describe('完成品の回路(T286)', () => {
  for (const s of KIT_SAMPLES) {
    describe(s.title, () => {
      const { settings, board } = s.file;
      it('その場で鳴らす: 1 秒分の計算が 500 ms 以内', () => {
        const built = buildLive(board, labStageFor(settings));
        if (typeof built === 'string') throw new Error(built);
        expect(built.tap.fullScaleV).toBe(5); // 測定点 1 の物差し
        const eng = createLiveEngine({ netlist: built.netlist, tap: built.tap, sampleRate: 48000 });
        const id = board.parts.find((p) => p.type === 'keyboard')?.id ?? '';
        eng.key(id, 440);
        const t0 = performance.now();
        eng.render(48000);
        expect(performance.now() - t0).toBeLessThan(500);
      });
    });
  }
});
