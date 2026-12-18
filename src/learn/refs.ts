// 単元・章・面の番号を id で書く(T335・T339)。章の JSON の `[[id]]`・`[[章:id]]`・`[[面:id]]`・`[[番:id]]` を、読み込むときに番号にする。
import { fail } from './validate';

const REF = /\[\[([^\[\]]*)\]\]/g;

/**
 * 単元の id → '13-7'、'章:' + 単元の id → '第 13 章'。
 * stageIds(面の並び)の i 番目の id について、'面:' + id → 'ステージ <i+1>'、'番:' + id → '<i+1>'(範囲の「〜」「・」のあとに使う)。
 */
export function refTable(chapters: readonly { id: number; lessons: { id: string }[] }[], stageIds: readonly number[] = []): Map<string, string> {
  const table = new Map<string, string>();
  stageIds.forEach((id, i) => {
    table.set(`面:${id}`, `ステージ ${i + 1}`);
    table.set(`番:${id}`, String(i + 1));
  });
  for (const c of chapters) {
    c.lessons.forEach((l, i) => {
      table.set(l.id, `${c.id}-${i + 1}`);
      table.set(`章:${l.id}`, `第 ${c.id} 章`);
    });
  }
  return table;
}

/** 値の中のすべての文字列の参照を置き換えた写しを返す(元は変えない)。 */
export function expandRefs<T>(v: T, table: ReadonlyMap<string, string>, path = 'chapter'): T {
  if (typeof v === 'string') {
    return v.replace(REF, (all, key: string) => table.get(key) ?? fail(path, `の参照 ${all} の行き先がありません`)) as T;
  }
  if (Array.isArray(v)) return v.map((x, i) => expandRefs<unknown>(x, table, `${path}[${i}]`)) as T;
  if (typeof v === 'object' && v !== null) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, expandRefs<unknown>(x, table, `${path}.${k}`)])) as T;
  }
  return v;
}
