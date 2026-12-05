// 面に入ったときの支給の知らせの文(純粋)。
import { CATALOG } from '../board/catalog';
import { formatValue, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';

/**
 * 「抵抗 1 kΩ・2 kΩ、コンデンサ 10 µF が在庫と手持ちに入った」のような支給の知らせ(個数は言わない)。
 * 同じ種類の値は「・」でつなぎ(値の小さい順)、値のない品物は名前だけ。何もなければ空文字。
 */
export function grantedMessage(granted: Record<ItemKey, number>): string {
  const groups: { type: PartType; label: string; values: number[] }[] = [];
  const names: string[] = [];
  for (const [key, n] of Object.entries(granted)) {
    if (n <= 0) continue;
    const item = parseItemKey(key);
    if (!item) {
      names.push(key);
    } else if (item.value === undefined) {
      names.push(CATALOG[item.type].label);
    } else {
      const label = CATALOG[item.type].label;
      const g = groups.find((x) => x.label === label);
      if (g) g.values.push(item.value);
      else groups.push({ type: item.type, label, values: [item.value] });
    }
  }
  const parts = [
    ...groups.map(({ type, label, values }) => `${label} ${[...values].sort((a, b) => a - b).map((v) => formatValue(type, v)).join('・')}`),
    ...names,
  ];
  // 値で終わるときは「1.8 kΩ が」と間を空ける
  const gap = names.length === 0 ? ' ' : '';
  return parts.length === 0 ? '' : `${parts.join('、')}${gap}が在庫と手持ちに入った`;
}
