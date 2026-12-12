import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, setPartValue, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { diagnose } from './diagnose';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { getTarget } from './target';
import type { Target } from '../judge/judge';
import type { Evaluation } from './evaluate';
import type { StageDef } from './types';

/** 想定解の部品 id の値を差し替えた盤面を診断する。 */
function diagnoseWith(stageId: number, changes: Record<string, number>) {
  const stage = withoutKit(getStage(stageId)); // 部品セットにない値に替えて診断を見る
  let board: BoardState = stage.reference;
  for (const [id, value] of Object.entries(changes)) board = setPartValue(board, id, value);
  const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, board));
  return { ev, diag: diagnose(stage, getTarget(stage), ev) };
}

describe('diagnose: waveform', () => {
  it('想定解(合格)は手がかりなし・close でもない', () => {
    const { ev, diag } = diagnoseWith(2, {});
    expect(ev.judge?.passed).toBe(true);
    expect(diag).toEqual({ messages: [], close: false });
  });

  it('面 2: 1 kΩ + 1 kΩ(4.5 V)は「平均 1.5 V 高い」', () => {
    const { diag } = diagnoseWith(2, { p2: 1000, p3: 1000 });
    expect(diag.messages).toEqual(['出力が目標より平均 1.5 V 高い']);
    expect(diag.close).toBe(false);
  });

  it('面 2: 下の抵抗が小さいと「低い」', () => {
    const { diag } = diagnoseWith(2, { p2: 20000, p3: 1000 }); // 9 × 1/21 = 0.43 V
    expect(diag.messages[0]).toMatch(/目標より平均 2\.57 V 低い/);
  });

  it('面 6: 抵抗を 2 倍にすると「遅い」が出る', () => {
    const { diag } = diagnoseWith(6, { p3: 20000 });
    expect(diag.messages.length).toBeLessThanOrEqual(2);
    expect(diag.messages.some((m) => /変化が目標より約 [\d.]+ 秒遅い/.test(m))).toBe(true);
  });

  it('面 6: 抵抗を半分にすると「速い」', () => {
    const { diag } = diagnoseWith(6, { p3: 4700 });
    expect(diag.messages.some((m) => /秒速い/.test(m))).toBe(true);
  });

  it('何も組まない回路は「ほとんど変化していません」が先頭', () => {
    const stage = getStage(6);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, EMPTY_BOARD));
    const diag = diagnose(stage, getTarget(stage), ev);
    expect(diag.messages[0]).toBe('出力がほとんど変化していません');
    expect(diag.messages).toHaveLength(2);
  });

  it('面 4(プローブ 2 本)はラベルが付く', () => {
    const stage = getStage(4);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, EMPTY_BOARD));
    const diag = diagnose(stage, getTarget(stage), ev);
    expect(diag.messages.some((m) => m.startsWith('OUT1') || m.startsWith('OUT2'))).toBe(true);
  });

  it('誤差が許容の 2 倍以内(5〜10%)なら close', () => {
    const { ev, diag } = diagnoseWith(2, { p2: 22000 });
    const e = ev.judge?.error ?? 0;
    expect(e).toBeGreaterThan(0.05);
    expect(e).toBeLessThanOrEqual(0.1);
    expect(diag.close).toBe(true);
  });

  it('誤差が 10% を超えれば close でない', () => {
    const { diag } = diagnoseWith(2, { p2: 1000, p3: 1000 });
    expect(diag.close).toBe(false);
  });

  it('検証エラーがあると空', () => {
    const stage = getStage(2);
    const ev = { issues: ['x'], sim: null, judge: null, probes: [], probeLabels: [], pointNodes: null, playerCost: 0, burned: [], hot: [], ivCurves: null, penPicture: null, penLoops: null };
    expect(diagnose(stage, getTarget(stage), ev)).toEqual({ messages: [], close: false });
  });
});

describe('diagnose: ripple', () => {
  it('面 9: 小さいコンデンサは「リップルが上限の n 倍」', () => {
    const { ev, diag } = diagnoseWith(9, { p2: 0.0001 });
    expect(ev.judge?.passed).toBe(false);
    expect(diag.messages.some((m) => /^リップルが上限の [\d.]+ 倍です$/.test(m))).toBe(true);
  });

  it('面 9: 平均が外れていれば「平均が目標より … 低い」が先に出る', () => {
    const { ev, diag } = diagnoseWith(9, { p2: 0.00001 });
    expect(ev.judge?.passed).toBe(false);
    expect(diag.messages[0]).toMatch(/^平均が目標より [\d.]+ V (高い|低い)$/);
  });

  it('面 9: 想定解は空', () => {
    expect(diagnoseWith(9, {}).diag).toEqual({ messages: [], close: false });
  });
});

describe('diagnose: oscillation(T49)', () => {
  const base = getStage(8);
  const stage: StageDef = { ...base, judge: { type: 'oscillation', fromS: 0.05, tolerance: 0.05 } };
  const target: Target = { samples: [], oscillation: [{ hz: 10, pp: 9 }], referenceCost: 0 };
  const evaluation = (hz: number | null, pp: number, error: number): Evaluation => ({
    issues: [],
    sim: null,
    judge: {
      passed: false,
      error,
      perProbe: [error],
      oscillation: [{ hz, pp }],
      short: false,
      stars: { clear: false, precision: false, cost: false },
    },
    probes: [{ kind: 'voltage', node: 1 }],
    probeLabels: ['OUT'],
    pointNodes: null,
    playerCost: 0,
    burned: [],
    hot: [],
    ivCurves: null,
    penPicture: null,
    penLoops: null,
  });

  it('発振していなければ「発振していません」', () => {
    expect(diagnose(stage, target, evaluation(null, 0, 1))).toEqual({ messages: ['発振していません'], close: false });
  });

  it('周波数 → 振れ幅の順に最大 2 件', () => {
    const d = diagnose(stage, target, evaluation(11.2, 8.2, 0.12));
    expect(d.messages).toEqual(['周波数が 12% 高い', '振れ幅が 0.8 V 小さい']);
    expect(d.close).toBe(false);
  });

  it('close は誤差 ≤ 2 × tolerance', () => {
    const d = diagnose(stage, target, evaluation(9.3, 9, 0.07));
    expect(d.messages).toEqual(['周波数が 7% 低い']);
    expect(d.close).toBe(true);
  });
});

describe('diagnose: waveform の fromS(T49)', () => {
  it('判定区間の点で考える: 面 6 に fromS を付けると、区間の前だけの違いは手がかりにしない', () => {
    const base = getStage(6);
    const stage: StageDef = { ...base, judge: { type: 'waveform', tolerance: 0.05, fromS: 2.5 } };
    // 抵抗 2 倍: 立ち上がりは遅いが、2.5 s 以降はどちらもほぼ満充電に近い
    const board = setPartValue(base.reference, 'p3', 20000);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, board));
    const d = diagnose(stage, getTarget(stage), ev);
    expect(d.messages.some((m) => /秒遅い/.test(m))).toBe(false);
  });
});

describe('diagnose: つながっていない端子(T69)', () => {
  it('面 2 の想定解から配線を 1 本抜くと、手がかりの先頭がこの文になる', () => {
    const stage = getStage(2);
    const missing = stage.reference.wires.length - 1;
    const board: BoardState = { ...stage.reference, wires: stage.reference.wires.slice(0, missing) };
    const full = withFixedParts(stage.fixedParts, board);
    const ev = evaluateBoard(stage, full);
    const diag = diagnose(stage, getTarget(stage), ev, board);
    expect(diag.messages[0]).toMatch(/^つながっていない端子が \d+ か所あります\(黄色の輪\)$/);
    expect(diag.messages.length).toBeLessThanOrEqual(2);
  });
  it('想定解を測ったときは出ない', () => {
    const stage = getStage(2);
    const board = setPartValue(stage.reference, 'p2', 1000);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, board));
    const diag = diagnose(stage, getTarget(stage), ev, board);
    expect(diag.messages.join()).not.toContain('つながっていない');
  });
});
