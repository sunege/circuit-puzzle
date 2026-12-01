// 実験室: 周波数特性(ボード線図)を測る流れの持ち主(T131)。実験室を開いている間だけ。
import type { BoardState } from '../../board/model';
import { addSweepPoint, DEFAULT_SWEEP_RANGE, SWEEP_RANGES, sweepBlocker, sweepFreqsOf, sweepLabels, sweepPoint, sweepSources } from '../../stages/labSweep';
import type { SweepResult } from '../../stages/labSweep';
import type { StageDef } from '../../stages/types';
import type { BodeInput } from '../graphBode';
import type { LabGraphView } from '../labView';

export interface LabSweepSource {
  name: string;
  /** 正弦波なら true(そうでなければ「正弦波にして測ります」) */
  sine: boolean;
}

export interface LabSweep {
  /** グラフに渡す今の状態(盤面・入力・範囲が測ったときと違えば idle)。 */
  input(): BodeInput;
  /** 「入力」の選択肢(盤の信号源の並びの順)。 */
  sources(): LabSweepSource[];
  /** 測り始める(1 点ずつ setTimeout で区切る)。 */
  run(): void;
  /** 描き直しの判定に使う印(測っていなければ空)。 */
  key(): string;
  destroy(): void;
}

export interface LabSweepOptions {
  stage: StageDef;
  getPresent(): BoardState;
  getView(): LabGraphView;
  onChange(): void;
}

interface Job {
  board: BoardState;
  sourceId: string;
  range: number;
  freqs: number[];
  result: SweepResult;
  done: boolean;
}

export function createLabSweep(o: LabSweepOptions): LabSweep {
  let job: Job | null = null;
  let timer = 0;
  let serial = 0;

  const rangeOf = (): number => {
    const r = o.getView().sweepRange;
    return SWEEP_RANGES[r] ? r : DEFAULT_SWEEP_RANGE;
  };
  const sourceIdOf = (board: BoardState): string | undefined => {
    const list = sweepSources(board);
    return list[Math.min(Math.max(o.getView().sweepInput, 0), list.length - 1)]?.id;
  };
  /** 今の盤面・入力・範囲が job と同じか。 */
  const same = (j: Job): boolean => {
    const board = o.getPresent();
    return j.board === board && j.sourceId === sourceIdOf(board) && j.range === rangeOf();
  };
  const cancel = (): void => {
    window.clearTimeout(timer);
    timer = 0;
  };

  const step = (): void => {
    timer = 0;
    const j = job;
    if (!j || j.done) return;
    if (!same(j)) {
      job = null;
      serial++;
      o.onChange();
      return;
    }
    const i = j.result.freqs.length;
    j.result = addSweepPoint(j.result, j.freqs[i], sweepPoint(o.stage, j.board, j.sourceId, j.freqs[i]));
    j.done = j.result.freqs.length === j.freqs.length;
    serial++;
    if (!j.done) timer = window.setTimeout(step, 0);
    o.onChange();
  };

  const run = (): void => {
    const board = o.getPresent();
    const sourceId = sourceIdOf(board);
    if (sourceId === undefined || sweepBlocker(o.stage, board, sourceId) !== null) return;
    if (job && !job.done && same(job)) return; // 測っている最中
    cancel();
    job = { board, sourceId, range: rangeOf(), freqs: sweepFreqsOf(rangeOf()), result: { freqs: [], probes: [], labels: sweepLabels(o.stage, board) }, done: false };
    serial++;
    o.onChange();
    timer = window.setTimeout(step, 0);
  };

  return {
    input() {
      const board = o.getPresent();
      const r = SWEEP_RANGES[rangeOf()];
      const cur = job !== null && same(job) ? job : null;
      return {
        status: !cur ? 'idle' : cur.done ? 'done' : 'running',
        done: cur?.result.freqs.length ?? 0,
        total: cur?.freqs.length ?? sweepFreqsOf(rangeOf()).length,
        result: cur?.result ?? null,
        blocker: sweepBlocker(o.stage, board, sourceIdOf(board)),
        range: { fMin: r.fMin, fMax: r.fMax },
        onRun: run,
      };
    },
    sources: () => sweepSources(o.getPresent()).map((p, i) => ({ name: `信号源 ${i + 1}`, sine: (p.params?.wave ?? 'sine') === 'sine' })),
    run,
    key: () => (job !== null && same(job) ? `w${serial}` : job ? 'w-' : ''),
    destroy: cancel,
  };
}
