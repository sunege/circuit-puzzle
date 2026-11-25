import { BATTERY_VALUES, CAPACITOR_VALUES, INDUCTOR_VALUES, RESISTOR_VALUES } from './eseries';
import type { PartType } from './model';

export type ValueKind = 'volts' | 'ohms' | 'farads' | 'henries';

export interface TerminalDef {
  name: string;
  dx: number;
  dy: number;
}

export interface PartDef {
  type: PartType;
  label: string; // 表示名
  terminals: TerminalDef[]; // rot 0 のオフセット
  /** 本体が占める格子点(rot 0 のオフセット)。端子ではない。他の部品・配線と重ねられない。 */
  body: { dx: number; dy: number }[];
  valueKind: ValueKind | null;
  placeable: boolean; // プレイヤーが置けるか
  /**
   * 置いた後に値をスライダで変えられるか(可変抵抗・可変コンデンサ用。T32)。
   * false の部品は、操作パネルの「交換」で手持ちの別の値の品物に差し替える。今ある部品はすべて false。
   */
  adjustable: boolean;
  defaultValue?: number;
  candidates?: readonly number[]; // 値の候補(allowedValues がないときの既定)
}

const TWO_BODY = [{ dx: 1, dy: 0 }];

const two = (a: string, b: string): TerminalDef[] => [
  { name: a, dx: 0, dy: 0 },
  { name: b, dx: 2, dy: 0 },
];

export const PART_TYPES: readonly PartType[] = [
  'battery',
  'resistor',
  'capacitor',
  'inductor',
  'switch',
  'spdt',
  'diode',
  'acSource',
  'ammeter',
];

export const CATALOG: Record<PartType, PartDef> = {
  battery: {
    type: 'battery',
    label: '電池',
    terminals: two('pos', 'neg'),
    body: TWO_BODY,
    valueKind: 'volts',
    placeable: true,
    adjustable: false,
    defaultValue: 9,
    candidates: BATTERY_VALUES,
  },
  resistor: {
    type: 'resistor',
    label: '抵抗',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: 'ohms',
    placeable: true,
    adjustable: false,
    defaultValue: 1000,
    candidates: RESISTOR_VALUES,
  },
  capacitor: {
    type: 'capacitor',
    label: 'コンデンサ',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: 'farads',
    placeable: true,
    adjustable: false,
    defaultValue: 1e-5,
    candidates: CAPACITOR_VALUES,
  },
  inductor: {
    type: 'inductor',
    label: 'インダクタ',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: 'henries',
    placeable: true,
    adjustable: false,
    defaultValue: 0.1,
    candidates: INDUCTOR_VALUES,
  },
  switch: {
    type: 'switch',
    label: 'スイッチ',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  spdt: {
    type: 'spdt',
    label: '切替スイッチ',
    terminals: [
      { name: 'common', dx: 0, dy: 0 },
      { name: 'a', dx: 2, dy: -1 },
      { name: 'b', dx: 2, dy: 1 },
    ],
    body: [
      { dx: 1, dy: 0 },
      { dx: 2, dy: 0 },
    ],
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  diode: {
    type: 'diode',
    label: 'ダイオード',
    terminals: two('anode', 'cathode'),
    body: TWO_BODY,
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  acSource: {
    type: 'acSource',
    label: '交流電源',
    terminals: two('pos', 'neg'),
    body: TWO_BODY,
    valueKind: null,
    placeable: false,
    adjustable: false,
  },
  ammeter: {
    type: 'ammeter',
    label: '電流計',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: null,
    placeable: false,
    adjustable: false,
  },
};
