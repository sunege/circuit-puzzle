// 選択のコピーと貼り付け(T254)。selection.ts から呼ぶ。
import { pushBoard } from '../state';
import { lastClip, lastClipAnchor, setLastClip, setLastClipAnchor } from '../lastClip';
import { CELL } from './geometry';
import { copiedText, copySelection, pasteClip, pasteClipAt } from './clipboard';
import type { BoardState, GridPoint } from '../../board/model';
import type { Clip, PasteResult } from './clipboard';
import type { InteractionCtx } from './context';
import type { MultiSelection } from './multiSelect';

export interface SelectionClip {
  /** 選んでいるものをコピーする。コピーしたら true(選んでいない・コピーできるものがないときは案内を出して false か、選んでいなければ何もせず false)。 */
  copy(): boolean;
  /** コピーしたものを貼る。貼れなければ理由を案内に出す。貼れたら貼ったものを範囲選択にする。 */
  paste(): boolean;
  /** 格子点 at の近くに貼る(右クリック。T265)。コピーしていない・故障の面・ロック中は何もせず false。断られたら理由を案内に出す。 */
  pasteAt(at: GridPoint): boolean;
}

export function createSelectionClip(ctx: InteractionCtx, flash: (message: string, ms?: number) => void, setArmed: (key: null) => void): SelectionClip {
  const { opts } = ctx;
  const { store, stage } = opts;
  /** いま選んでいる部品・配線の id。 */
  const current = (): MultiSelection | null => {
    if (ctx.multi) return ctx.multi;
    if (ctx.selected) return { parts: [ctx.selected], wires: [] };
    if (ctx.selectedWire) return { parts: [], wires: [ctx.selectedWire] };
    return null;
  };
  /** 貼り付けの共通部分。貼れたら貼ったものを範囲選択にして履歴に積む。 */
  const apply = (run: (board: BoardState, clip: Clip) => PasteResult): boolean => {
    const clip = lastClip();
    if (!clip || stage.fault || opts.isLocked?.()) return false;
    const r = run(ctx.present(), clip);
    if (!r.ok) {
      flash(r.reason);
      return false;
    }
    setArmed(null);
    ctx.selected = null;
    ctx.selectedWire = null;
    ctx.selectedMarker = null;
    ctx.multi = r.selection;
    pushBoard(store, r.board);
    ctx.render();
    setLastClipAnchor(r.bounds.min); // 続けて貼ると、ここから (2, 2) ずつ右下へ並ぶ
    // 貼ったもの(値の文字の分に 1 マスの余白)が表示の外なら、見える所までパンする
    const { min, max } = r.bounds;
    opts.viewport.reveal({ x: min.x * CELL, y: min.y * CELL, w: (max.x - min.x) * CELL, h: (max.y - min.y) * CELL }, CELL);
    return true;
  };
  return {
    copy() {
      const sel = current();
      if (!sel || stage.fault || opts.isLocked?.()) return false;
      const clip = copySelection(ctx.present(), sel);
      if (!clip) {
        flash('コピーできる部品がありません');
        return false;
      }
      setLastClip(clip);
      flash(copiedText(clip));
      opts.onToolChange(); // 「貼り付け」を押せるようにする
      return true;
    },
    paste: () => apply((board, clip) => pasteClip(board, stage, clip, store.getState().save, lastClipAnchor() ?? undefined)),
    pasteAt: (at) => apply((board, clip) => pasteClipAt(board, stage, clip, at, store.getState().save)),
  };
}
