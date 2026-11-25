// 可変抵抗・可変コンデンサの調整(`PlacedPart.setting`)から、実際の抵抗・容量と表示の文字を求める(T45)。純粋。
import { formatValue } from './items';
import type { PlacedPart } from './model';

/** 可変抵抗の片側の抵抗の下限(Ω)。両端に回しきっても 0 Ω にしない。 */
export const POT_MIN_OHMS = 1e-3;

/** 可変抵抗の a–w・w–b の抵抗。total は全体の抵抗、setting は 0〜1。 */
export function potResistances(total: number, setting: number): { aw: number; wb: number } {
  return { aw: Math.max(total * setting, POT_MIN_OHMS), wb: Math.max(total * (1 - setting), POT_MIN_OHMS) };
}

/** 可変コンデンサの容量 = 最大 × 10^(s−1)(最大の 1/10〜最大を対数で)。 */
export function varcapFarads(max: number, setting: number): number {
  return max * 10 ** (setting - 1);
}

/** 有効数字 3 桁(末尾の 0 も残す。「40.0 µF」)の容量の文字。 */
function farads3(f: number): string {
  const n = (x: number): string => x.toPrecision(3);
  if (f >= 1e-3) return `${n(f * 1e3)} mF`;
  if (f >= 1e-7) return `${n(f * 1e6)} µF`;
  return `${n(f * 1e9)} nF`;
}

/** 調整の割合の文字(「41.1%」)。 */
export function settingPercent(setting: number): string {
  return `${(setting * 100).toFixed(1)}%`;
}

/**
 * 調整できる部品の、今の効き方が分かる文字。可変抵抗は「10 kΩ 41.1%」、可変コンデンサは今の容量「40.0 µF」。
 * それ以外の部品・値か調整のない部品は null。
 */
export function adjustedText(part: Pick<PlacedPart, 'type' | 'value' | 'setting'>): string | null {
  if (part.value === undefined || part.setting === undefined) return null;
  if (part.type === 'pot') return `${formatValue('pot', part.value)} ${settingPercent(part.setting)}`;
  if (part.type === 'varcap') return farads3(varcapFarads(part.value, part.setting));
  return null;
}

/** スライダの下に添える説明(可変抵抗は両側の抵抗、可変コンデンサは動かせる範囲)。 */
export function adjustDetail(part: Pick<PlacedPart, 'type' | 'value' | 'setting'>): string {
  if (part.value === undefined || part.setting === undefined) return '';
  if (part.type === 'pot') {
    const { aw, wb } = potResistances(part.value, part.setting);
    const ohms = (r: number): string => (r < 1 ? '0 Ω' : formatValue('resistor', r));
    return `a–w ${ohms(aw)}・w–b ${ohms(wb)}`;
  }
  if (part.type === 'varcap') return `${farads3(varcapFarads(part.value, 0))}〜${farads3(part.value)}`;
  return '';
}
