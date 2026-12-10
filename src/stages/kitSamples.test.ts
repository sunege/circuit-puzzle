// シンセのキットの完成品の回路 3 つ(T286): 盤の検証・置き場所・測定の値・その場で鳴らす速さ。
import { describe, expect, it } from 'vitest';
import { placementConflict } from '../board/layout';
import { parseLabFile, stringifyLabFile } from '../game/labFile';
import { readProbe } from '../sim/probe';
import { buildLive } from '../ui/live/liveBuild';
import { createLiveEngine } from '../ui/live/liveEngine';
import { evaluateBoard } from './evaluate';
import { labStageFor } from './lab';
import { FILTER_KNOBS, FULL_KNOBS, KIT_SAMPLES, filterSynth, fullSynth, kitKey, smallestSynth } from './kitSamples';
import type { LabSample } from './labSamples';

/** 回路の測定: 観測 0.5 s で A4 を 0.3 s まで押した OUT1 の波形(時刻と電圧)。 */
function measure(sample: LabSample, board = sample.file.board) {
  const ev = evaluateBoard(labStageFor(sample.file.settings), board);
  const sim = ev.sim;
  if (!sim) throw new Error(`シミュレーションできません: ${ev.issues.join(' / ')}`);
  return { ev, sim, t: sim.times, v: readProbe(sim, ev.probes[0]) };
}
const maxAbs = (t: Float64Array, v: Float64Array, from: number, to: number): number => {
  let m = 0;
  for (let i = 0; i < t.length; i++) if (t[i] >= from && t[i] < to) m = Math.max(m, Math.abs(v[i]));
  return m;
};
const rms = (t: Float64Array, v: Float64Array, from: number, to: number): number => {
  let s = 0;
  let n = 0;
  for (let i = 0; i < t.length; i++) if (t[i] >= from && t[i] <= to) (s += v[i] * v[i], n++);
  return Math.sqrt(s / n);
};

describe('完成品の回路(T286)', () => {
  it('3 つ。題が重ならず、鍵は kit:<題>', () => {
    expect(KIT_SAMPLES.map((s) => s.title)).toEqual(['いちばん小さなシンセ', 'フィルタのシンセ', 'フルセットのシンセ']);
    expect(new Set(KIT_SAMPLES.map((s) => kitKey(s.title))).size).toBe(3);
  });

  for (const s of KIT_SAMPLES) {
    describe(s.title, () => {
      const { settings, board } = s.file;
      it('回路ファイルとして書き出して読み戻せる。音響モード・観測 0.5 s・盤の大きさに収まる', () => {
        const r = parseLabFile(stringifyLabFile(s.file));
        expect('error' in r ? r.error : '').toBe('');
        if ('file' in r) expect(r.file).toEqual(s.file);
        expect(settings).toMatchObject({ durationS: 0.5, mode: 'audio' });
      });
      it('鍵盤 1 個(のこぎり波・A4)・測定点 OUT1 だけ・スピーカーなし。置き場所の重なりがない', () => {
        const keyboards = board.parts.filter((p) => p.type === 'keyboard');
        expect(keyboards).toHaveLength(1);
        expect(keyboards[0].params).toEqual({ wave: 'saw', amplitude: 5, hz: 440 });
        expect(board.parts.some((p) => p.type === 'speaker')).toBe(false);
        expect(board.markerOff).toEqual(['OUT2', 'OUT3']);
        for (const p of board.parts) {
          const others = { ...board, parts: board.parts.filter((q) => q.id !== p.id) };
          expect(placementConflict(others, p, undefined, settings.rows - 1), `${p.id} ${p.type}`).toBeNull();
        }
      });
      it('測定: issues・焼けた部品・ショート・警告がなく、押している間(0.05〜0.3 s)の OUT1 は 1 V 以上 9 V 以下', () => {
        const { ev, sim, t, v } = measure(s);
        expect(ev.issues).toEqual([]);
        expect(ev.burned).toEqual([]);
        expect(sim.short).toBeNull();
        expect(sim.warnings).toEqual([]);
        expect(ev.probeLabels).toEqual(['OUT1']);
        const peak = maxAbs(t, v, 0.05, 0.3);
        expect(peak).toBeGreaterThanOrEqual(1);
        expect(peak).toBeLessThanOrEqual(9);
      });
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

  it('1: つまみ(音量)を上げると大きくなる', () => {
    const small = measure(KIT_SAMPLES[0], smallestSynth(0.8).board());
    const big = measure(KIT_SAMPLES[0], smallestSynth(0.2).board());
    expect(maxAbs(big.t, big.v, 0.05, 0.3)).toBeGreaterThan(3 * maxAbs(small.t, small.v, 0.05, 0.3));
  });

  it('2: カットオフのつまみを 0.2 と 0.8 にすると、押している間の実効値が 20 % 以上違う', () => {
    const at = (cutoff: number): number => {
      const m = measure(KIT_SAMPLES[1], filterSynth({ ...FILTER_KNOBS, cutoff }).board());
      return rms(m.t, m.v, 0.05, 0.3);
    };
    const [a, b] = [at(0.2), at(0.8)];
    expect(Math.abs(a - b) / Math.min(a, b)).toBeGreaterThanOrEqual(0.2);
  });

  it('2: つまみの全体(レゾナンス 0〜1・カットオフ 0〜1 の四隅)で、盤は誤りなく計算できる', () => {
    for (const cutoff of [0, 1]) {
      for (const reso of [0, 1]) {
        const { ev, sim } = measure(KIT_SAMPLES[1], filterSynth({ cutoff, reso }).board());
        expect(ev.issues).toEqual([]);
        expect(sim.short).toBeNull();
      }
    }
  });

  it('1・2: 離して 5 ms 後から観測の終わりまで(0.305〜0.5 s)の OUT1 の |電圧| の最大が 0.01 V 未満(乗算器のゲートで音が消える)', () => {
    for (const s of KIT_SAMPLES.slice(0, 2)) {
      const { t, v } = measure(s);
      expect(maxAbs(t, v, 0.305, 0.5 + 1e-9), s.title).toBeLessThan(0.01);
    }
  });

  it('3: 離してから 0.15 s 後(0.45 s)の振れ幅が、押している間の最大の 0.1 未満。余韻のつまみで長さが変わる', () => {
    const after = (release: number): number => {
      const m = measure(KIT_SAMPLES[2], fullSynth({ ...FULL_KNOBS, release }).board());
      return maxAbs(m.t, m.v, 0.45, 0.455) / maxAbs(m.t, m.v, 0.05, 0.3);
    };
    expect(after(FULL_KNOBS.release)).toBeLessThan(0.1);
    expect(after(0)).toBeLessThan(after(1)); // つまみを上げると余韻が長い
    expect(after(1)).toBeGreaterThan(0.1);
  });

  it('3: 離したあとに逆向きのとげ(ENV が負になる)で音が戻らない: 離した直後の 5 ms 窓が、押している間の最大を超えない', () => {
    const { t, v } = measure(KIT_SAMPLES[2]);
    expect(maxAbs(t, v, 0.3, 0.305)).toBeLessThanOrEqual(maxAbs(t, v, 0.05, 0.3));
  });
});
