// 実験室: 拡大した区間を細かく計算し直した結果の持ち主(T129)。実験室を開いている間だけ。
import { labStageDt } from '../../stages/lab';
import { labRefineDt, refineLabWindow } from '../../stages/labRefine';
import type { RefinedWindow } from '../../stages/labRefine';
import type { StageDef } from '../../stages/types';
import type { BoardState } from '../../board/model';
import { timeWindow } from '../labView';
import type { LabGraphView } from '../labView';
import type { Measurement } from '../measure';

/** 刻みの文字(「5 µs」「0.25 ms」)。 */
export function formatStep(dt: number): string {
  const trim = (x: number): string => String(Number(x.toPrecision(3)));
  if (dt >= 1) return `${trim(dt)} s`;
  if (dt >= 1e-3) return `${trim(dt * 1e3)} ms`;
  return `${trim(dt * 1e6)} µs`;
}

export interface LabRefine {
  /** 今の窓・盤面で有効な細かい結果(なければ null)。 */
  current(): RefinedWindow | null;
  /** 「この区間を細かく計算」を出せるか(拡大中・新しい測定・元の計算が粗い・まだ計算していない)。 */
  canRefine(): boolean;
  running(): boolean;
  /** ボタンを押した: 次のフレームで計算する。 */
  run(): void;
  /** 描き直しの判定に使う印(細かい結果が有効なら一意の文字列、なければ空)。 */
  key(): string;
  /** グラフの左下の注意(細かく計算した区間の刻み。なければ null)。 */
  note(): string | null;
}

export interface LabRefineOptions {
  stage: StageDef;
  getMeasurement(): Measurement | null;
  getPresent(): BoardState;
  getView(): LabGraphView;
  /** グラフの描画の枠の幅(px。まだ描いていなければ 0)。 */
  plotWidth(): number;
  onChange(): void;
}

interface Stored {
  board: BoardState;
  t0: number;
  t1: number;
  result: RefinedWindow;
  serial: number;
}

export function createLabRefine(o: LabRefineOptions): LabRefine {
  const d = o.stage.durationS;
  let stored: Stored | null = null;
  let running = false;
  let serial = 0;
  const fresh = (): Measurement | null => {
    const m = o.getMeasurement();
    return m && m.evaluation.sim && m.board === o.getPresent() ? m : null;
  };
  const window = (): { t0: number; t1: number } | null => {
    const v = o.getView();
    return v.time === null ? null : timeWindow(v, d);
  };
  const current = (): RefinedWindow | null => {
    const m = fresh();
    const w = window();
    if (!stored || !m || !w || stored.board !== m.board) return null;
    return Math.abs(stored.t0 - w.t0) < 1e-12 && Math.abs(stored.t1 - w.t1) < 1e-12 ? stored.result : null;
  };
  const canRefine = (): boolean => {
    const m = fresh();
    const w = window();
    if (!m || !w || o.getView().mode !== 'wave' || m.evaluation.probes.length === 0 || current() !== null) return false;
    const width = o.plotWidth();
    const dt = labStageDt(o.stage, m.board);
    if (!(width > 0) || labRefineDt(w.t0, w.t1) >= dt) return false;
    return (w.t1 - w.t0) / dt < width / 2;
  };
  return {
    current,
    canRefine,
    running: () => running,
    run: () => {
      const m = fresh();
      const w = window();
      if (running || !m || !w) return;
      running = true;
      o.onChange();
      requestAnimationFrame(() => {
        const r = refineLabWindow(o.stage, m.board, w.t0, w.t1);
        running = false;
        if (!('error' in r)) stored = { board: m.board, t0: w.t0, t1: w.t1, result: r, serial: ++serial };
        o.onChange();
      });
    },
    key: () => (current() && stored ? `r${stored.serial}` : ''),
    note: () => {
      const r = current();
      return r ? `細かく計算した区間(刻み ${formatStep(r.dt)})` : null;
    },
  };
}
