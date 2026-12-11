import type { BoardState } from '../../board/model';
import { evaluateBoard } from '../../stages/evaluate';
import type { Evaluation } from '../../stages/evaluate';
import type { StageDef } from '../../stages/types';

/** 1 回の評価がこれを超える面では、仮の盤面(触っている途中)の評価を間引く。 */
export const SLOW_EVAL_MS = 50;
/** 間引くときの評価の間隔。 */
export const THROTTLE_MS = 150;

export interface EvalSchedulerOptions {
  stage: StageDef;
  /** 評価し終えたとき(画面への反映)。 */
  onEvaluated(ev: Evaluation, board: BoardState): void;
  /** 仮の盤面(確定した盤面と違う盤面。調整のスライダ・部品を動かしている途中)か。 */
  isPreview(board: BoardState): boolean;
  /** 評価時間をコンソールに出さない(テスト)。 */
  quiet?: boolean;
  /** 差し替え用(テスト)。 */
  raf?(cb: () => void): number;
  caf?(id: number): void;
  evaluate?(stage: StageDef, board: BoardState): Evaluation;
  now?(): number;
  setTimer?(cb: () => void, ms: number): number;
  clearTimer?(id: number): void;
}

export interface EvalScheduler {
  /** 盤面を評価する予約。連続操作中は 1 フレーム 1 回にまとめ、最新の盤面だけ残す。 */
  schedule(board: BoardState): void;
  /** まだ評価していなければその場で評価して onEvaluated を呼び、評価を返す。 */
  evaluateNow(board: BoardState): Evaluation;
  /** 評価を返す(同じ盤面なら直前の評価。onEvaluated は呼ばない)。 */
  peek(board: BoardState): Evaluation;
  /** 直前の評価(なければ null)。 */
  last(): Evaluation | null;
  /**
   * 評価を休ませる(つまみをつかんでいる間。T289)。休んでいる間の schedule は最新の盤面を覚えるだけで評価しない。
   * hold(false) で、覚えた盤面があれば次のフレームで 1 回評価する。evaluateNow・peek は休んでいても評価する。
   */
  hold(on: boolean): void;
  destroy(): void;
}

/** 盤面が変わるたびの評価を受け持つ。仮の盤面は、重い面では SLOW_EVAL_MS を超えたら THROTTLE_MS 間隔に間引く(T67)。 */
export function createEvalScheduler(opts: EvalSchedulerOptions): EvalScheduler {
  const { stage } = opts;
  const raf = opts.raf ?? ((cb) => requestAnimationFrame(cb));
  const caf = opts.caf ?? ((id) => cancelAnimationFrame(id));
  const evaluate = opts.evaluate ?? evaluateBoard;
  const now = opts.now ?? (() => performance.now());
  const setTimer = opts.setTimer ?? ((cb, ms) => window.setTimeout(cb, ms));
  const clearTimer = opts.clearTimer ?? ((id) => window.clearTimeout(id));

  let last: Evaluation | null = null;
  let evaluated: BoardState | null = null;
  let pending: BoardState | null = null;
  let frame = 0;
  let timer = 0;
  let lastMs = 0;
  let lastAt = -Infinity;
  let held = false;

  const run = (b: BoardState): Evaluation => {
    evaluated = b;
    const t0 = now();
    const ev = evaluate(stage, b);
    last = ev;
    lastAt = now();
    lastMs = lastAt - t0;
    if (import.meta.env.DEV && !opts.quiet) console.log(`[eval] ステージ ${stage.id}: ${lastMs.toFixed(1)} ms`);
    opts.onEvaluated(ev, b);
    return ev;
  };

  const flush = (): void => {
    frame = 0;
    timer = 0;
    if (held) return; // 休んでいる間は盤面を覚えたまま
    const next = pending;
    pending = null;
    if (next && next !== evaluated) run(next);
  };

  return {
    schedule(b) {
      if (b === evaluated) {
        pending = null; // 評価ずみの盤面に戻った(ドラッグを置けずに戻した)。休んでいる間に覚えた仮の盤面は捨てる
        return;
      }
      if (b === pending) return;
      pending = b;
      if (held) return;
      const slowPreview = opts.isPreview(b) && lastMs > SLOW_EVAL_MS;
      if (!slowPreview) {
        // 確定した盤面・軽い面は、待たずに次のフレームで
        if (timer) {
          clearTimer(timer);
          timer = 0;
        }
        if (!frame) frame = raf(flush);
        return;
      }
      if (frame || timer) return;
      const wait = THROTTLE_MS - (now() - lastAt);
      if (wait > 0) timer = setTimer(flush, wait);
      else frame = raf(flush);
    },
    evaluateNow: (b) => (b === evaluated && last ? last : run(b)),
    peek: (b) => (b === evaluated && last ? last : evaluate(stage, b)),
    last: () => last,
    hold(on) {
      if (held === on) return;
      held = on;
      if (on) {
        if (frame) caf(frame);
        if (timer) clearTimer(timer);
        frame = 0;
        timer = 0;
        return;
      }
      if (pending && pending !== evaluated) frame = raf(flush);
      else pending = null;
    },
    destroy() {
      if (frame) caf(frame);
      if (timer) clearTimer(timer);
      frame = 0;
      timer = 0;
    },
  };
}
