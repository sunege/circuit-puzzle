import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { allStages, getStage } from '../stages';
import type { StageDef } from '../stages/types';
import { pinLanes, splitOverline, timingBands, timingLaneCount, timingLanes, timingMinHeight, TIMING_POINTS } from './timingModel';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
const logicStages = (): StageDef[] => allStages().filter((s) => s.judge.type === 'logic');
const texts = (cells: { text: string }[]): string[] => cells.map((c) => c.text);

describe('timingBands', () => {
  it('論理の面の全部で、各行の atS が自分の区間に入り、区間は観測時間をすき間なく分ける。id 132 のほかは等分', () => {
    const stages = logicStages();
    expect(stages.length).toBeGreaterThanOrEqual(11);
    for (const stage of stages) {
      const bands = timingBands(stage);
      const n = bands.length;
      expect(n, `面 ${stage.id}`).toBe(stage.judge.type === 'logic' ? stage.judge.rows.length : -1);
      expect(bands[0].t0).toBeCloseTo(0, 9);
      expect(bands[n - 1].t1).toBeCloseTo(stage.durationS, 9);
      bands.forEach((b, k) => {
        expect(b.atS, `面 ${stage.id} 行 ${k}`).toBeGreaterThanOrEqual(b.t0);
        expect(b.atS, `面 ${stage.id} 行 ${k}`).toBeLessThanOrEqual(b.t1);
        if (k > 0) expect(b.t0).toBe(bands[k - 1].t1);
        if (stage.id !== 132) expect(b.t1, `面 ${stage.id} 行 ${k}`).toBeCloseTo(((k + 1) * stage.durationS) / n, 9);
      });
    }
  });

  it('面 132 は入力の変わる時刻で区切る', () => {
    const b = timingBands(getStage(132));
    const edges = [0, 0.4, 0.8, 1, 1.2, 1.6, 2, 2.4, 2.8, 3, 3.2, 3.6];
    expect(b).toHaveLength(edges.length);
    b.forEach((band, k) => expect(band.t0, `行 ${k}`).toBeCloseTo(edges[k], 9));
    expect(b[b.length - 1].t1).toBeCloseTo(getStage(132).durationS, 9);
  });

  it('面 69 の区間は 0〜0.5・0.5〜1・1〜1.5・1.5〜2', () => {
    const b = timingBands(getStage(69));
    expect(b.map((x) => [x.t0, x.t1])).toEqual([[0, 0.5], [0.5, 1], [1, 1.5], [1.5, 2]]);
  });

  it('入力の変わる時刻の数が行の数と合わない面は等分する', () => {
    // 面 69 の S̄ のスイッチに切り替えを 1 つ足して、時刻を 4 つにする(行は 4 つ)
    const stage = getStage(69);
    const extra: StageDef = {
      ...stage,
      fixedParts: stage.fixedParts.map((p) => (p.id === 's1' ? { ...p, timing: { start: 1, flips: [0.3, 0.5] } } : p)),
    };
    expect(timingBands(extra).map((x) => x.t0)).toEqual([0, 0.5, 1, 1.5]);
  });

  it('時刻の数が合っても、atS が区間に入らなければ等分する', () => {
    const stage = getStage(69);
    const skewed: StageDef = {
      ...stage,
      fixedParts: stage.fixedParts.map((p) => (p.id === 's1' ? { ...p, timing: { start: 1, flips: [0.9] } } : p)),
    };
    expect(timingBands(skewed).map((x) => x.t0)).toEqual([0, 0.5, 1, 1.5]);
  });

  it('論理の面でなければ空', () => {
    expect(timingBands(getStage(1))).toEqual([]);
    expect(timingLanes(getStage(1), null)).toEqual([]);
  });
});

describe('入力の札の印', () => {
  it('すべての論理の面で、judge.inputs の名前ごとに同じ札の印が stage.markers にある', () => {
    for (const stage of logicStages()) {
      if (stage.judge.type !== 'logic') continue;
      for (const name of stage.judge.inputs) expect(stage.markers.some((m) => m.label === name), `面 ${stage.id} の ${name}`).toBe(true);
    }
  });
});

describe('timingLanes', () => {
  const stage = getStage(68);

  it('面 68 の想定解: 段は A・B・OUT の目標・OUT の順で、OUT は 0・1・1・0 で全部 ok、A は 1・1・0・0', () => {
    const ev = evaluateBoard(stage, solution(stage));
    const lanes = timingLanes(stage, ev);
    expect(lanes.map((l) => l.name)).toEqual(['A', 'B', 'OUT', 'OUT']);
    expect(lanes.map((l) => l.kind)).toEqual(['in', 'in', 'want', 'out']);
    const [, , want, out] = lanes;
    expect(texts(out.cells)).toEqual(['0', '1', '1', '0']);
    expect(out.cells.every((c) => c.tone === 'ok')).toBe(true);
    expect(texts(lanes[0].cells)).toEqual(['1', '1', '0', '0']);
    expect(texts(lanes[1].cells)).toEqual(['1', '0', '1', '0']);
    expect(lanes[0].cells.every((c) => c.tone === 'plain')).toBe(true);
    for (const l of [lanes[0], lanes[1], out]) expect(l.series?.values.length).toBe(TIMING_POINTS);
    expect(want.want).toEqual([0, 1, 1, 0]);
    expect(want.series).toBeNull();
    expect(out.want).toBeNull();
  });

  it('想定解の NAND を 1 つ外した盤では OUT に ng か undecided が出て、目標の段は測る前と同じまま', () => {
    const board = solution(stage);
    const broken: BoardState = { ...board, parts: board.parts.filter((p) => p.id !== 'p1') };
    const ev = evaluateBoard(stage, broken);
    expect(ev.issues).toEqual([]);
    const [, , want, out] = timingLanes(stage, ev);
    expect(out.cells.some((c) => c.tone === 'ng' || c.tone === 'undecided')).toBe(true);
    expect(want).toEqual(timingLanes(stage, null)[2]);
    expect(texts(want.cells)).toEqual(['0', '1', '1', '0']);
  });

  it('評価なしでは入力が rows[].in の段差、目標の段が期待の数字で、出力の段は線も数字もない', () => {
    const lanes = timingLanes(stage, null);
    expect(texts(lanes[0].cells)).toEqual(['1', '1', '0', '0']);
    expect(texts(lanes[1].cells)).toEqual(['1', '0', '1', '0']);
    expect(texts(lanes[2].cells)).toEqual(['0', '1', '1', '0']);
    expect(lanes[2].kind).toBe('want');
    expect(lanes[3].kind).toBe('out');
    expect(lanes[3].cells).toEqual([]);
    expect(lanes[3].series).toBeNull();
    // 入力の段差は区間ごとに 5 V か 0 V(最後の点も最後の行の値)
    const a = lanes[0].series?.values ?? [];
    expect(a[0]).toBe(5);
    expect(a[a.length - 1]).toBe(0);
  });

  it('オシロのピンの段は入力と出力の間に入り、点の電圧を読む。隠したチャンネル・節点のない点は段にしない', () => {
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
    const line = (ch: 0 | 1, point: { x: number; y: number }, hidden = false) => ({ ch, evaluation: ev, point, hidden, toggle: () => {}, faded: false });
    const nand = { x: 9, y: 5 }; // 最初の NAND の出力
    const lanes = timingLanes(stage, ev, pinLanes(stage, [line(0, nand)]));
    expect(lanes.map((l) => l.name)).toEqual(['A', 'B', 'CH1', 'OUT', 'OUT']);
    expect(lanes[2].kind).toBe('pin');
    expect(lanes[2].color).toBe('ch1');
    expect(texts(lanes[2].cells)).toEqual(['0', '1', '1', '1']);
    expect(pinLanes(stage, [line(1, nand), line(0, nand)]).map((l) => l.name)).toEqual(['CH1', 'CH2']);
    expect(pinLanes(stage, [line(0, nand, true), line(1, { x: 99, y: 99 })])).toEqual([]);
    expect(pinLanes(stage, undefined)).toEqual([]);
  });

  it('extra は入力と出力の間に入る', () => {
    const pin = { name: 'CH1', kind: 'pin' as const, color: 'ch1' as const, series: null, cells: [], want: null };
    expect(timingLanes(stage, null, [pin]).map((l) => l.name)).toEqual(['A', 'B', 'CH1', 'OUT', 'OUT']);
  });

  it('面 71(入力 3・出力 2)の段の数は 7(目標 2 つを含む)、面 69 の名前は上線で分かれる', () => {
    expect(timingLanes(getStage(71), null)).toHaveLength(7);
    expect(timingLaneCount(getStage(71))).toBe(7);
    expect(timingLaneCount(getStage(71), 2)).toBe(9);
    expect(timingMinHeight(9)).toBe(18 + 18 + 22 * 9);
    const names = timingLanes(getStage(69), null).map((l) => l.name);
    expect(names).toEqual(['S̄', 'R̄', 'Q', 'Q', 'Q̄', 'Q̄']);
    expect(names.map((n) => splitOverline(n))).toEqual([
      { base: 'S', overline: true },
      { base: 'R', overline: true },
      { base: 'Q', overline: false },
      { base: 'Q', overline: false },
      { base: 'Q', overline: true },
      { base: 'Q', overline: true },
    ]);
  });
});
