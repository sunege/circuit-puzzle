// 手持ちの「品物」のキー。値を持つ種類は値ごとに別の品物として数える(T31)。純粋。
import { CATALOG, LAB_ONLY_TYPES, PART_TYPES } from './catalog';
import { LAB_CAPACITOR_VALUES } from './eseries';
import type { PartType, PlacedPart } from './model';

/** `resistor:10000`・`capacitor:0.0001`・`battery:1.5`・`switch` のような品物のキー。 */
export type ItemKey = string;

export interface ParsedItem {
  type: PartType;
  value?: number;
}

/** 値を持つ種類か(battery / resistor / capacitor / inductor / pot / varcap / zener / transformer / delay)。 */
export function hasItemValue(type: PartType): boolean {
  return CATALOG[type].valueKind !== null;
}

/**
 * 品物のキーを作る。値を持つ種類は `${type}:${String(value)}`、持たない種類は type だけ。
 * value は候補リストの要素そのものを渡す(検証はしない。正しいキーかは parseItemKey で調べる)。
 */
export function itemKey(type: PartType, value?: number): ItemKey {
  return hasItemValue(type) && value !== undefined ? `${type}:${String(value)}` : type;
}

/** 盤上の部品に対応する品物のキー。 */
export function partItemKey(part: Pick<PlacedPart, 'type' | 'value'>): ItemKey {
  return itemKey(part.type, part.value);
}

/** その種類の既定の値の品物(値のない種類は type)。 */
export function defaultItemKey(type: PartType): ItemKey {
  return itemKey(type, CATALOG[type].defaultValue);
}

/** 単元の面の `allowedValues` で使う、候補リストにない値(T336)。値の格子の桁には足さない。新しい値を使う面を作ったらここに足す(テストが落ちる)。 */
const LESSON_EXTRA_VALUES: Partial<Record<PartType, readonly number[]>> = {
  battery: [6, 12],
  resistor: [250, 500, 4000, 6000, 2200000],
  capacitor: [0.0022],
};

/**
 * キーを読む。プレイヤーが置ける種類で、値を持つ種類は候補リストにある値(と単元の面の値。書き方も `String` と同じ)、
 * 値を持たない種類は値なし、のときだけ返す。それ以外は null。
 */
export function parseItemKey(key: ItemKey): ParsedItem | null {
  const i = key.indexOf(':');
  const typeText = i < 0 ? key : key.slice(0, i);
  if (!PART_TYPES.includes(typeText as PartType)) return null;
  const type = typeText as PartType;
  if (!CATALOG[type].placeable && !LAB_ONLY_TYPES.includes(type)) return null; // 信号源・電流計は実験室のトレイだけに出る(T89・T183)
  if (!hasItemValue(type)) return i < 0 ? { type } : null;
  if (i < 0) return null;
  const text = key.slice(i + 1);
  const value = Number(text);
  if (String(value) !== text) return null;
  const candidates = CATALOG[type].candidates ?? [];
  const ok = candidates.includes(value) || (type === 'capacitor' && LAB_CAPACITOR_VALUES.includes(value)) || (LESSON_EXTRA_VALUES[type]?.includes(value) ?? false); // 実験室の小さいコンデンサ(T92)・単元の面の値(T336)
  return ok ? { type, value } : null;
}

/** 有効数字 3 桁に丸めて、末尾の 0 を落とした文字列にする。 */
function num(x: number): string {
  return String(Number(x.toPrecision(3)));
}

/** 素子の値を表示用の文字列にする(例: 9 V、10 kΩ、100 µF)。値のない素子は空文字。 */
export function formatValue(type: PartType, value: number | undefined): string {
  if (value === undefined) return '';
  switch (type) {
    case 'battery':
    case 'zener':
      return `${num(value)} V`;
    case 'resistor':
    case 'pot':
      if (value >= 1e6) return `${num(value / 1e6)} MΩ`;
      if (value >= 1e3) return `${num(value / 1e3)} kΩ`;
      return `${num(value)} Ω`;
    case 'capacitor':
    case 'varcap':
      if (value >= 1) return `${num(value)} F`;
      if (value >= 1e-3) return `${num(value * 1e3)} mF`;
      if (value >= 1e-7) return `${num(value * 1e6)} µF`;
      return `${num(value * 1e9)} nF`;
    case 'inductor':
      if (value >= 1) return `${num(value)} H`;
      if (value >= 1e-3) return `${num(value * 1e3)} mH`;
      return `${num(value * 1e6)} µH`; // ワールド 11 の 88 µH(T223)
    case 'transformer':
      return `${num(value)}:1`; // 巻数比(一次 : 二次。T189)
    case 'delay':
      return `${num(value * 1000)} ms`; // 遅れの長さ(T247)
    default:
      return '';
  }
}

/** 品物の表示名(「抵抗 10 kΩ」「スイッチ」)。読めないキーはそのまま返す。 */
export function itemLabel(key: ItemKey): string {
  const item = parseItemKey(key);
  if (!item) return key;
  const label = CATALOG[item.type].label;
  return item.value === undefined ? label : `${label} ${formatValue(item.type, item.value)}`;
}
