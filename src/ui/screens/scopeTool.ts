// オシロ(T257)の画面の状態: チャンネルごとの出し隠し・グラフに渡す線・状態の行の案内。ピンは盤(interaction)が持つ。
import type { BoardState } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import type { BoardInteraction } from '../board/interaction';
import type { ScopeLine } from '../graphScope';
import { canMeasure } from '../measure';
import { SCOPE_CHANNELS, scopePinsKey } from '../scopeModel';
import type { ScopeChannel, ScopePins } from '../scopeModel';

export interface ScopeToolOptions {
  /** グラフを描き直す(measure.refresh)。 */
  refresh(): void;
  /** 状態の行のオシロの案内(on = ピンを立てる状態で、まだ 1 本もない)。 */
  setStatus(on: boolean): void;
  /** 出力と同じ評価(同じ窓・同じ点の数)。ピンを立てたとき、いまの盤の評価を済ませておく(済んでいれば何もしない)。 */
  evaluate(board: BoardState): Evaluation;
  /** いまの盤。 */
  present(): BoardState;
  /** 線を選び直した(実験室の自動測定の表を合わせる。T385)。 */
  onLines?(): void;
  /** ピンを外した(移したときは呼ばない。実験室は CH の縦軸を自動に戻す。T386)。 */
  onUnpin?(ch: ScopeChannel): void;
}

export interface ScopeTool {
  /** 盤の操作をつなぐ(盤より先に作り、グラフはつなぐまで線を出さない)。 */
  attach(interaction: BoardInteraction): void;
  /** いまの回路の評価 now からピンのあるチャンネルの線。now が解けない(null・検証エラー)ときは最後の出力の評価 last を薄く。どちらもなければ線なし。 */
  lines(now: Evaluation | null, last: Evaluation | null): ScopeLine[];
  /** 直前に lines が返した線(グラフに出ているもの。実験室の自動測定が同じ評価で測る。T385)。 */
  current(): readonly ScopeLine[];
  /** グラフを描き直すかどうかの判定の文字。 */
  key(): string;
  /** ピンが変わった(いまの盤を評価して、線をすぐ描き直す)。 */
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
  const pins = () => interaction?.scopePins() ?? null;
  const flip = (ch: 0 | 1): void => void (hidden[ch] = !hidden[ch]);
  let current: readonly ScopeLine[] = [];
  let pinned: readonly ScopeChannel[] = [];
  const pick = (now: Evaluation | null, last: Evaluation | null): ScopeLine[] => {
    if (canMeasure(now) && now) return buildScopeLines(pins(), hidden, now, false, opts.refresh, flip);
    return last ? buildScopeLines(pins(), hidden, last, true, opts.refresh, flip) : [];
  };
  return {
    attach: (i) => void (interaction = i),
    lines(now, last) {
      const picked = pick(now, last);
      current = picked;
      opts.onLines?.();
      return picked;
    },
    current: () => current,
    key: () => {
      const p = pins();
      return p ? `${scopePinsKey(p)}|${hidden.join(',')}` : '';
    },
    changed() {
      const p = pins();
      const now = SCOPE_CHANNELS.filter((c) => p?.ch[c]);
      for (const c of pinned) if (!now.includes(c)) opts.onUnpin?.(c);
      pinned = now;
      if (p && p.order.length > 0) opts.evaluate(opts.present()); // 評価が済むと measure.refresh(ev) が呼ばれる
      opts.refresh();
    },
    sync: () => opts.setStatus((interaction?.isScope() ?? false) && (pins()?.order.length ?? 0) === 0), // 1 本立てたら案内は消す(グラフの線に重なるため)
  };
}
