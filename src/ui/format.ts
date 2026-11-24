import type { PartType } from '../board/model';

/** 有効数字 3 桁に丸めて、末尾の 0 を落とした文字列にする。 */
function num(x: number): string {
  return String(Number(x.toPrecision(3)));
}

/** 素子の値を表示用の文字列にする(例: 9 V、10 kΩ、100 µF)。値のない素子は空文字。 */
export function formatValue(type: PartType, value: number | undefined): string {
  if (value === undefined) return '';
  switch (type) {
    case 'battery':
      return `${num(value)} V`;
    case 'resistor':
      if (value >= 1e6) return `${num(value / 1e6)} MΩ`;
      if (value >= 1e3) return `${num(value / 1e3)} kΩ`;
      return `${num(value)} Ω`;
    case 'capacitor':
      if (value >= 1) return `${num(value)} F`;
      if (value >= 1e-3) return `${num(value * 1e3)} mF`;
      if (value >= 1e-7) return `${num(value * 1e6)} µF`;
      return `${num(value * 1e9)} nF`;
    default:
      return '';
  }
}
