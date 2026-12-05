// オシロ(T257)の画面の状態: チャンネルごとの出し隠し・グラフに渡す線・状態の行の案内。ピンは盤(interaction)が持つ。
import type { Evaluation } from '../../stages/evaluate';
import type { BoardInteraction } from '../board/interaction';
import type { ScopeLine } from '../graphScope';
import { SCOPE_CHANNELS, scopePinsKey } from '../scopeModel';

export interface ScopeToolOptions {
  /** グラフを描き直す(measure.refresh)。 */
  refresh(): void;
  /** もう「出力」したか。 */
  measured(): boolean;
  /** 状態の行のオシロの案内(on = ピンを立てる状態)。 */
  setStatus(on: boolean, measured: boolean): void;
}

export interface ScopeTool {
  /** 盤の操作をつなぐ(盤より先に作り、グラフはつなぐまで線を出さない)。 */
  attach(interaction: BoardInteraction): void;
  /** 最後に「出力」した評価から、ピンのあるチャンネルの線(faded = 直前の出力として薄く)。 */
  lines(evaluation: Evaluation, faded: boolean): ScopeLine[];
  /** グラフを描き直すかどうかの判定の文字。 */
  key(): string;
  /** ピンが変わった(線をすぐ描き直す)。 */
  changed(): void;
  /** 状態の行の案内を直す(立てる状態の入り切り・出力したとき)。 */
  sync(): void;
}

/** 出し隠しは面を開いている間だけ覚える。 */
export function createScopeTool(opts: ScopeToolOptions): ScopeTool {
  const hidden: [boolean, boolean] = [false, false];
  let interaction: BoardInteraction | null = null;
  const pins = () => interaction?.scopePins() ?? null;
  return {
    attach: (i) => void (interaction = i),
    lines(evaluation, faded) {
      const p = pins();
      if (!p) return [];
      return SCOPE_CHANNELS.flatMap((ch): ScopeLine[] => {
        const point = p.ch[ch];
        if (!point) return [];
        const toggle = (): void => {
          hidden[ch] = !hidden[ch];
          opts.refresh();
        };
        return [{ ch, evaluation, point, hidden: hidden[ch], toggle, faded }];
      });
    },
    key: () => {
      const p = pins();
      return p ? `${scopePinsKey(p)}|${hidden.join(',')}` : '';
    },
    changed: () => opts.refresh(),
    sync: () => opts.setStatus(interaction?.isScope() ?? false, opts.measured()),
  };
}
