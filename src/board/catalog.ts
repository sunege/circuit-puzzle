import {
  BATTERY_VALUES,
  CAPACITOR_VALUES,
  DELAY_VALUES,
  INDUCTOR_VALUES,
  POT_VALUES,
  RESISTOR_VALUES,
  TRANSFORMER_RATIOS,
  VARCAP_VALUES,
  ZENER_VALUES,
} from './eseries';
import { gate } from './catalogGate';
import type { PartType } from './model';

export type ValueKind = 'volts' | 'ohms' | 'farads' | 'henries' | 'ratio' | 'seconds';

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
   * 置いた後に調整(`PlacedPart.setting`)をスライダで変えられるか(可変抵抗・可変コンデンサ。T45)。
   * 値(全体の抵抗・最大の容量)は他の部品と同じく「交換」で品物を差し替える。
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
  'pot',
  'varcap',
  'switch',
  'spdt',
  'diode',
  'led',
  'zener',
  'npn',
  'pnp',
  'nmos',
  'pmos',
  'opamp',
  'gateAnd',
  'gateOr',
  'gateNot',
  'gateNand',
  'gateNor',
  'gateXor',
  'transformer',
  'multiplier',
  'delay',
  'keyboard',
  'tracer',
  'pen',
  'acSource',
  'ammeter',
  'speaker',
];

/** 実験室のトレイだけに出る種類(T89 信号源・T183 電流計・T194 スピーカー・T283 鍵盤・T292 カーブトレーサー)。`placeable` は false のまま。 */
export const LAB_ONLY_TYPES: readonly PartType[] = ['acSource', 'ammeter', 'speaker', 'keyboard', 'tracer', 'pen'];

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
  pot: {
    // 可変抵抗(ボリューム): 両端 a・b と中点 w。a–w が R·s、w–b が R·(1−s)
    type: 'pot',
    label: '可変抵抗',
    terminals: [
      { name: 'a', dx: 0, dy: 0 },
      { name: 'b', dx: 2, dy: 0 },
      { name: 'w', dx: 1, dy: -1 },
    ],
    body: TWO_BODY,
    valueKind: 'ohms',
    placeable: true,
    adjustable: true,
    defaultValue: 10000,
    candidates: POT_VALUES,
  },
  varcap: {
    // 可変コンデンサ: 容量は 最大 × 10^(s−1)
    type: 'varcap',
    label: '可変コンデンサ',
    terminals: two('a', 'b'),
    body: TWO_BODY,
    valueKind: 'farads',
    placeable: true,
    adjustable: true,
    defaultValue: 1e-4,
    candidates: VARCAP_VALUES,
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
  led: {
    // LED: 降下 2.0 V。流れる電流で盤の上で光る(T46)
    type: 'led',
    label: 'LED',
    terminals: two('anode', 'cathode'),
    body: TWO_BODY,
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  zener: {
    // ツェナーダイオード: 値は降伏電圧(T46)
    type: 'zener',
    label: 'ツェナー',
    terminals: two('anode', 'cathode'),
    body: TWO_BODY,
    valueKind: 'volts',
    placeable: true,
    adjustable: false,
    defaultValue: 5.1,
    candidates: ZENER_VALUES,
  },
  npn: {
    // トランジスタ NPN(T47): 切替スイッチと同じ形。ベースが基準点、コレクタが上、エミッタが下
    type: 'npn',
    label: 'トランジスタ',
    terminals: [
      { name: 'base', dx: 0, dy: 0 },
      { name: 'collector', dx: 2, dy: -1 },
      { name: 'emitter', dx: 2, dy: 1 },
    ],
    body: [
      { dx: 1, dy: 0 },
      { dx: 2, dy: 0 },
    ],
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  pnp: {
    // トランジスタ PNP(T100): NPN と同じ形で、エミッタが上・コレクタが下(電源の + 側にエミッタをつなぐ)
    type: 'pnp',
    label: 'トランジスタ(PNP)',
    terminals: [
      { name: 'base', dx: 0, dy: 0 },
      { name: 'emitter', dx: 2, dy: -1 },
      { name: 'collector', dx: 2, dy: 1 },
    ],
    body: [
      { dx: 1, dy: 0 },
      { dx: 2, dy: 0 },
    ],
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  nmos: {
    // FET(N チャネル。T101): NPN と同じ形。ゲートが基準点、ドレインが上、ソースが下
    type: 'nmos',
    label: 'FET(N)',
    terminals: [
      { name: 'gate', dx: 0, dy: 0 },
      { name: 'drain', dx: 2, dy: -1 },
      { name: 'source', dx: 2, dy: 1 },
    ],
    body: [
      { dx: 1, dy: 0 },
      { dx: 2, dy: 0 },
    ],
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  pmos: {
    // FET(P チャネル。T101): 同じ形で、ソースが上・ドレインが下(電源の + 側にソースをつなぐ)
    type: 'pmos',
    label: 'FET(P)',
    terminals: [
      { name: 'gate', dx: 0, dy: 0 },
      { name: 'source', dx: 2, dy: -1 },
      { name: 'drain', dx: 2, dy: 1 },
    ],
    body: [
      { dx: 1, dy: 0 },
      { dx: 2, dy: 0 },
    ],
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  opamp: {
    // オペアンプ(T48): − が上・+ が下の入力、out が右。本体は三角形が覆う点。電源は内蔵
    type: 'opamp',
    label: 'オペアンプ',
    terminals: [
      { name: 'minus', dx: 0, dy: -1 },
      { name: 'plus', dx: 0, dy: 1 },
      { name: 'out', dx: 3, dy: 0 },
    ],
    body: [
      { dx: 1, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 1, dy: 1 },
      { dx: 2, dy: 0 },
    ],
    valueKind: null,
    placeable: true,
    adjustable: false,
  },
  gateAnd: gate('gateAnd', 'AND'),
  gateOr: gate('gateOr', 'OR'),
  gateNot: { ...gate('gateNot', 'NOT'), terminals: [{ name: 'a', dx: 0, dy: 0 }, { name: 'y', dx: 3, dy: 0 }] },
  gateNand: gate('gateNand', 'NAND'),
  gateNor: gate('gateNor', 'NOR'),
  gateXor: gate('gateXor', 'XOR'),
  // 乗算器(T231): 論理ゲートと同じ形。X が上・Y が下の入力、OUT が右。OUT = X × Y ÷ 10 V。値なし
  multiplier: gate('multiplier', '乗算器', ['x', 'y', 'out']),
  // 遅延の IC(T247): NOT ゲートと同じ形。IN が左・OUT が右。OUT = τ 秒前の IN。値は遅れの長さ [s]
  delay: {
    ...gate('delay', '遅延'),
    terminals: [{ name: 'inp', dx: 0, dy: 0 }, { name: 'out', dx: 3, dy: 0 }],
    valueKind: 'seconds',
    defaultValue: 0.3,
    candidates: DELAY_VALUES,
  },
  // 鍵盤(T283): 乗算器を左右に反転した形。com が左、音 out が右上・ゲート gate が右下。実験室だけ(`LAB_ONLY_TYPES`)
  keyboard: {
    ...gate('keyboard', '鍵盤'),
    terminals: [{ name: 'com', dx: 0, dy: 0 }, { name: 'out', dx: 3, dy: -1 }, { name: 'gate', dx: 3, dy: 1 }],
    placeable: false,
  },
  // カーブトレーサー(T292): 鍵盤と同じ形。com(−)が左、+ が右上・step(B)が右下。実験室だけ。com は盤の GND につながる
  tracer: { ...gate('tracer', 'カーブトレーサー'), terminals: [{ name: 'com', dx: 0, dy: 0 }, { name: 'plus', dx: 3, dy: -1 }, { name: 'step', dx: 3, dy: 1 }], placeable: false },
  // お絵かきペン(T297): トレーサーと同じ形。com(−)が左、x が右上・y が右下。実験室だけ。com は盤の GND につながる
  pen: { ...gate('pen', 'お絵かきペン'), terminals: [{ name: 'com', dx: 0, dy: 0 }, { name: 'x', dx: 3, dy: -1 }, { name: 'y', dx: 3, dy: 1 }], placeable: false },
  transformer: {
    // トランス(T189): 左が一次 p1(上)・p2(下)、右が二次 s1(上)・s2(下)。p1・s1 が巻き始め。値は巻数比 n(n : 1)
    type: 'transformer',
    label: 'トランス',
    terminals: [
      { name: 'p1', dx: 0, dy: -1 },
      { name: 'p2', dx: 0, dy: 1 },
      { name: 's1', dx: 3, dy: -1 },
      { name: 's2', dx: 3, dy: 1 },
    ],
    body: [-1, 0, 1].flatMap((dy) => [{ dx: 1, dy }, { dx: 2, dy }]),
    valueKind: 'ratio',
    placeable: true,
    adjustable: false,
    defaultValue: 10,
    candidates: TRANSFORMER_RATIOS,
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
  speaker: { type: 'speaker', label: 'スピーカー', terminals: two('a', 'b'), body: TWO_BODY, valueKind: null, placeable: false, adjustable: false },
};

/**
 * 部品のまとまり(T120): トレイの 1 つのボタンにまとめ、置いたあとに種類だけを替えられる組。
 * 同じまとまりの種類は端子の位置と本体の形が同じ(種類を替えても位置・向き・配線はそのまま)。'gate' は NOT だけ端子の数が違う(本体は同じ)。
 */
export type PartFamily = 'transistor' | 'gate';

export const PART_FAMILIES: Record<PartFamily, readonly PartType[]> = {
  transistor: ['npn', 'pnp', 'nmos', 'pmos'],
  gate: ['gateAnd', 'gateOr', 'gateNot', 'gateNand', 'gateNor', 'gateXor'],
};

/** まとまりのボタンの名前。 */
export const PART_FAMILY_LABELS: Record<PartFamily, string> = {
  transistor: 'トランジスタ',
  gate: '論理ゲート',
};

/** 仲間の種類の短い名前(種類のチップに出す)。カード・ショップは `CATALOG[type].label` のまま。 */
export const FAMILY_MEMBER_LABELS: Partial<Record<PartType, string>> = {
  npn: 'NPN',
  pnp: 'PNP',
  nmos: 'FET(N)',
  pmos: 'FET(P)',
  gateAnd: 'AND',
  gateOr: 'OR',
  gateNot: 'NOT',
  gateNand: 'NAND',
  gateNor: 'NOR',
  gateXor: 'XOR',
};

const FAMILY_KEYS = Object.keys(PART_FAMILIES) as PartFamily[];

/** その種類が属するまとまり。なければ null。 */
export function familyOf(type: PartType): PartFamily | null {
  return FAMILY_KEYS.find((f) => PART_FAMILIES[f].includes(type)) ?? null;
}
