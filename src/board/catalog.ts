import { BATTERY_VALUES, CAPACITOR_VALUES, RESISTOR_VALUES } from './eseries';
import type { PartType } from './model';

export type ValueKind = 'volts' | 'ohms' | 'farads';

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
    defaultValue: 1e-5,
    candidates: CAPACITOR_VALUES,
  },
  switch: {
    type: 'switch',
    label: 'スイッチ',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: null,
    placeable: true,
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
  },
  diode: {
    type: 'diode',
    label: 'ダイオード',
    terminals: two('anode', 'cathode'),
    body: TWO_BODY,
    valueKind: null,
    placeable: true,
  },
  acSource: {
    type: 'acSource',
    label: '交流電源',
    terminals: two('pos', 'neg'),
    body: TWO_BODY,
    valueKind: null,
    placeable: false,
  },
  ammeter: {
    type: 'ammeter',
    label: '電流計',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: null,
    placeable: false,
  },
};
