// 面に入ったときの支給の知らせの文(純粋)。
import { CATALOG } from '../board/catalog';
import { formatValue, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';

/**
 * 「抵抗 1.8 kΩ を 2 個、もらった」「コンデンサ 10 µF・100 µF・1000 µF を 1 個ずつ、もらった」のような支給の知らせ。
 * 同じ種類で同じ個数の品物は値を「・」でつないで 1 つにまとめる(値の小さい順)。何もなければ空文字。
 */
export function grantedMessage(granted: Record<ItemKey, number>): string {
  const groups: { type: PartType | null; n: number; label: string; values: number[] }[] = [];
  for (const [key, n] of Object.entries(granted)) {
    if (n <= 0) continue;
    const item = parseItemKey(key);
    if (!item) {
      groups.push({ type: null, n, label: key, values: [] });
      continue;
    }
    const same = groups.find((g) => g.type === item.type && g.n === n && item.value !== undefined && g.values.length > 0);
    if (same && item.value !== undefined) same.values.push(item.value);
    else groups.push({ type: item.type, n, label: CATALOG[item.type].label, values: item.value === undefined ? [] : [item.value] });
  }
  if (groups.length === 0) return '';
  const parts = groups.map(({ type, n, label, values }) => {
    if (type === null || values.length === 0) return `${label}を ${n} 個`;
    const text = [...values].sort((a, b) => a - b).map((v) => formatValue(type, v)).join('・');
    return `${label} ${text} を ${n} 個${values.length > 1 ? 'ずつ' : ''}`;
  });
  return `${parts.join('、')}、もらった`;
}
