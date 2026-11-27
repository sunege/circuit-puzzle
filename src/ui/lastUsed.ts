// 種類ごとに「最後に置いた・交換した品物」(T82)。アプリを開いている間だけ覚える(セーブには入れない)。
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';

const last = new Map<PartType, ItemKey>();

export function lastUsedKey(type: PartType): ItemKey | undefined {
  return last.get(type);
}

export function setLastUsed(key: ItemKey): void {
  const type = parseItemKey(key)?.type;
  if (type) last.set(type, key);
}

/** テスト用。 */
export function clearLastUsed(): void {
  last.clear();
}
