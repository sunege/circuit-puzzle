// オシロ(T257)の画面の状態: チャンネルごとの出し隠し・グラフに渡す線・状態の行の案内。ピンは盤(interaction)が持つ。
import type { BoardState } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import type { BoardInteraction } from '../board/interaction';
import type { ScopeLine } from '../graphScope';
import { canMeasure } from '../measure';
import { SCOPE_CHANNELS, scopePinsKey } from '../scopeModel';
import type { ScopePins } from '../scopeModel';

export interface ScopeToolOptions {
  /** グラフを描き直す(measure.refresh)。 */
  refresh(): void;
  /** もう「出力」したか。 */
  measured(): boolean;
  /** 状態の行のオシロの案内(on = ピンを立てる状態)。 */
  setStatus(on: boolean): void;
  /** 出力と同じ評価(同じ窓・同じ点の数)。 */
  evaluate(board: BoardState): Evaluation;
  /** いまの盤。 */
  present(): BoardState;
}

export interface ScopeTool {
  /** 盤の操作をつなぐ(盤より先に作り、グラフはつなぐまで線を出さない)。 */
  attach(interaction: BoardInteraction): void;
  /** 最後に「出力」した評価から、ピンのあるチャンネルの線(faded = 直前の出力として薄く)。 */
  lines(evaluation: Evaluation, faded: boolean): ScopeLine[];
  /** まだ「出力」していないとき、ピンを立てた時の評価から出す線(盤を変えたあとは薄く)。 */
  early(): ScopeLine[];
  /** グラフを描き直すかどうかの判定の文字。 */
  key(): string;
  /** ピンが変わった(出力の前なら評価し直して、線をすぐ描き直す)。 */
  changed(): void;
  /** 状態の行の案内を直す(立てる状態の入り切り)。 */
  sync(): void;
}

/** ピンのあるチャンネルの線(出し隠しの状態 hidden を使う)。 */
export function buildScopeLines(pins: ScopePins | null, hidden: readonly boolean[], evaluation: Evaluation, faded: boolean, refresh: () => void, flip: (ch: 0 | 1) => void): ScopeLine[] {
  if (!pins) return [];
  return SCOPE_CHANNELS.flatMap((ch): ScopeLine[] => {
    const point = pins.ch[ch];
    if (!point) return [];
    const toggle = (): void => (flip(ch), refresh());
    return [{ ch, evaluation, point, hidden: hidden[ch] ?? false, toggle, faded }];
  });
}

/** 出し隠しは面を開いている間だけ覚える。 */
export function createScopeTool(opts: ScopeToolOptions): ScopeTool {
  const hidden: [boolean, boolean] = [false, false];
  let interaction: BoardInteraction | null = null;
  let early: { board: BoardState; evaluation: Evaluation } | null = null; // 出力の前にピンを立てたときの評価
  let serial = 0;
  const pins = () => interaction?.scopePins() ?? null;
  return {
    attach: (i) => void (interaction = i),
    lines: (evaluation, faded) => buildScopeLines(pins(), hidden, evaluation, faded, opts.refresh, (ch) => void (hidden[ch] = !hidden[ch])),
    early() {
      if (!early) return [];
      return buildScopeLines(pins(), hidden, early.evaluation, early.board !== opts.present(), opts.refresh, (ch) => void (hidden[ch] = !hidden[ch]));
    },
    key: () => {
      const p = pins();
      return p ? `${scopePinsKey(p)}|${hidden.join(',')}|${serial}|${early && early.board !== opts.present() ? 'f' : ''}` : '';
    },
    changed() {
      const p = pins();
      if (!opts.measured() && p && p.order.length > 0) {
        const board = opts.present();
        const evaluation = opts.evaluate(board); // 出力と同じ評価。解けない回路は線を出さない
        early = canMeasure(evaluation) ? { board, evaluation } : null;
        serial++;
      }
      opts.refresh();
    },
    sync: () => opts.setStatus(interaction?.isScope() ?? false),
  };
}
