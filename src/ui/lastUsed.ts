// 種類ごとに「最後に置いた・交換した品物」(T82)と、まとまりごとに「最後に置いた・替えた種類」(T120)。
// 交換のポップアップで最後に選んだタブ(T252)。アプリを開いている間だけ覚える(セーブには入れない)。
import { familyOf } from '../board/catalog';
import type { PartFamily } from '../board/catalog';
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';

const last = new Map<PartType, ItemKey>();
const lastFamily = new Map<PartFamily, PartType>();
export type SwapTab = 'favorite' | 'all';
let swapTab: SwapTab = 'favorite';

/** 交換のポップアップで最後に選んだタブ(初めは ★)。 */
export function lastSwapTab(): SwapTab {
  return swapTab;
}

export function setLastSwapTab(tab: SwapTab): void {
  swapTab = tab;
}

export function lastUsedKey(type: PartType): ItemKey | undefined {
  return last.get(type);
}

/** そのまとまりで最後に置いた・替えた種類(T120)。 */
export function lastFamilyType(family: PartFamily): PartType | undefined {
  return lastFamily.get(family);
}

export function setLastUsed(key: ItemKey): void {
  const type = parseItemKey(key)?.type;
  if (!type) return;
  last.set(type, key);
  const family = familyOf(type);
  if (family) lastFamily.set(family, type);
}

/** テスト用。 */
export function clearLastUsed(): void {
  last.clear();
  lastFamily.clear();
  swapTab = 'favorite';
}
