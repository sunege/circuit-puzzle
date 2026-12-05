import type { ItemKey } from '../../board/items';
import type { PlacedPart } from '../../board/model';
import { stepSetting } from '../valueSlider';
import type { InteractionCtx } from './context';

export interface SelectionKeyDeps {
  ctx: InteractionCtx;
  setArmed(key: ItemKey | null): void;
  clearSelection(): void;
  deleteSelected(): void;
  rotateSelected(): void;
  selectedPart(): PlacedPart | undefined;
  commitSetting(id: string, setting: number): void;
  /** 隣の値へ(T253)。 */
  step(dir: 1 | -1): void;
}

/** 盤面のキー操作(Esc・Delete / Backspace・R・[ ]・, .)。 */
export function createSelectionKeys(d: SelectionKeyDeps): (e: KeyboardEvent) => void {
  const { ctx, opts } = { ctx: d.ctx, opts: d.ctx.opts };
  return (e) => {
    if (opts.isLocked?.()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') {
      d.setArmed(null);
      if (ctx.tool) {
        ctx.tool = null;
        opts.onToolChange();
      }
      d.clearSelection();
    } else if ((ctx.selected || ctx.selectedWire || ctx.multi) && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      d.deleteSelected();
    } else if (ctx.selected && !opts.stage.fault && (e.key === 'r' || e.key === 'R')) {
      d.rotateSelected();
    } else if (ctx.selected && !e.ctrlKey && !e.metaKey && !e.altKey && [',', '.', '<', '>'].includes(e.key)) {
      // 値を隣へ(T253)。`,` `<` は小さい値、`.` `>` は大きい値
      e.preventDefault();
      d.step(e.key === ',' || e.key === '<' ? -1 : 1);
    } else if (ctx.selected && ['[', ']', '{', '}'].includes(e.key)) {
      // 調整を 1 段(Shift で 10 段)動かす。US 配列の Shift+[ は {
      const part = d.selectedPart();
      if (part?.setting === undefined) return;
      e.preventDefault();
      const dir = e.key === '[' || e.key === '{' ? -1 : 1;
      d.commitSetting(part.id, stepSetting(part.setting, dir * (e.shiftKey ? 10 : 1)));
    }
  };
}
