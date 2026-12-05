// 実験室の回路例のお気に入りと最近開いたもの(T244): `LabSave.favorites`・`recent` の出し入れ。
import { isLabExampleKey } from './labExamples';
import type { LabExampleGroup, LabExampleItem } from './labExamples';
import type { SaveData } from './progress';

export const RECENT_MAX = 5;

export const favoritesOf = (save: SaveData): readonly string[] => save.lab?.favorites ?? [];
export const recentOf = (save: SaveData): readonly string[] => save.lab?.recent ?? [];
export const isFavorite = (save: SaveData, key: string): boolean => favoritesOf(save).includes(key);

/** お気に入りに入れる・外す(入れた順)。空になったら項目ごと省く。 */
export function toggleFavorite(save: SaveData, key: string): SaveData {
  const cur = favoritesOf(save);
  const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
  const { favorites: _f, ...rest } = save.lab ?? {};
  return { ...save, lab: next.length > 0 ? { ...rest, favorites: next } : rest };
}

/** 最近開いた鍵を先頭に入れる(同じ鍵は前から消す。5 つまで)。 */
export function pushRecent(save: SaveData, key: string): SaveData {
  const next = [key, ...recentOf(save).filter((k) => k !== key)].slice(0, RECENT_MAX);
  return { ...save, lab: { ...save.lab, recent: next } };
}

/** 文字列の配列だけ残し、重複を除く(読み込み用)。配列でなければ空。 */
export function cleanKeyList(v: unknown, max = Infinity): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const k of v) if (typeof k === 'string' && !out.includes(k)) out.push(k);
  return out.slice(0, max);
}

export const FAVORITE_GROUP_ID = -1;
export const RECENT_GROUP_ID = -2;

/** 並びの全部から鍵の順に項目を拾う(知らない鍵は飛ばす)。 */
function pick(groups: readonly LabExampleGroup[], keys: readonly string[]): LabExampleItem[] {
  const byKey = new Map<string, LabExampleItem>();
  for (const g of groups) for (const i of g.items) byKey.set(i.key, i);
  return keys.filter(isLabExampleKey).flatMap((k) => byKey.get(k) ?? []);
}

/** 先頭に出す「お気に入り」(入れた順)と「最近開いた」(新しい順)の欄。空の欄は出さない。 */
export function pinnedGroups(groups: readonly LabExampleGroup[], save: SaveData): LabExampleGroup[] {
  const favorites = pick(groups, favoritesOf(save));
  const recent = pick(groups, recentOf(save));
  return [
    { id: FAVORITE_GROUP_ID, title: 'お気に入り', items: favorites },
    { id: RECENT_GROUP_ID, title: '最近開いた', items: recent },
  ].filter((g) => g.items.length > 0);
}
