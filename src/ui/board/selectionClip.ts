// 選択のコピーと貼り付け(T254)。selection.ts から呼ぶ。
import { pushBoard } from '../state';
import { lastClip, setLastClip } from '../lastClip';
import { copiedText, copySelection, pasteClip } from './clipboard';
import type { InteractionCtx } from './context';
import type { MultiSelection } from './multiSelect';

export interface SelectionClip {
  /** 選んでいるものをコピーする。コピーしたら true(選んでいない・コピーできるものがないときは案内を出して false か、選んでいなければ何もせず false)。 */
  copy(): boolean;
  /** コピーしたものを貼る。貼れなければ理由を案内に出す。貼れたら貼ったものを範囲選択にする。 */
  paste(): boolean;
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
    paste() {
      const clip = lastClip();
      if (!clip || stage.fault || opts.isLocked?.()) return false;
      const r = pasteClip(ctx.present(), stage, clip, store.getState().save);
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
      return true;
    },
  };
}
