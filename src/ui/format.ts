// 値の書式は盤面側(品物の表示名と共通)に置いた。UI からはここ経由で使う。
export { formatValue } from '../board/items';

/** 電圧・電流の「ずれ」を表示用にする。小数 1〜2 桁(例: 0.8、1.5、0.35)。単位は V か mA(x は V か A で渡す)。 */
export function formatQuantity(x: number, unit: 'V' | 'mA'): string {
  const v = unit === 'mA' ? x * 1000 : x;
  const one = v.toFixed(1);
  const two = v.toFixed(2);
  return `${Number(one) === Number(two) ? one : two} ${unit}`;
}
