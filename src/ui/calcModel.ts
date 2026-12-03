// 道具「回路の電卓」(T187)の計算と書式。入力も出力も SI の基本単位(V・Ω・F・H・A・s・Hz・W)。DOM に触れない。

/** 分圧の出力。R1 が上、R2 が GND 側。 */
export function divider(vin: number, r1: number, r2: number): number {
  return (vin * r2) / (r1 + r2);
}

export function combine(r1: number, r2: number): { series: number; parallel: number } {
  return { series: r1 + r2, parallel: (r1 * r2) / (r1 + r2) };
}

/** RC の時定数。t63 は 63% まで変わる時間(= τ)、settle はほぼ落ち着く時間(5τ)。 */
export function timeConstant(r: number, c: number): { tau: number; t63: number; settle: number } {
  const tau = r * c;
  return { tau, t63: tau, settle: 5 * tau };
}

export function lcPeriod(l: number, c: number): { period: number; freq: number } {
  const period = 2 * Math.PI * Math.sqrt(l * c);
  return { period, freq: 1 / period };
}

/** LED に直列に入れる抵抗と、その抵抗が使う電力。電池の電圧が足りない・0 以下の入力は null。 */
export function ledResistor(v: number, vf: number, i: number): { r: number; power: number } | null {
  if (!(v > 0) || !(vf > 0) || !(i > 0) || v <= vf) return null;
  return { r: (v - vf) / i, power: (v - vf) * i };
}

const PREFIXES: readonly { exp: number; sym: string }[] = [
  { exp: -12, sym: 'p' },
  { exp: -9, sym: 'n' },
  { exp: -6, sym: 'µ' },
  { exp: -3, sym: 'm' },
  { exp: 0, sym: '' },
  { exp: 3, sym: 'k' },
  { exp: 6, sym: 'M' },
];

/** 3 桁の有効数字で接頭辞を付ける(「667 Ω」「62.8 ms」「6.00 V」)。数でなければ「—」。 */
export function formatSi(x: number, unit: string): string {
  if (!Number.isFinite(x)) return '—';
  if (x === 0) return `0.00 ${unit}`;
  const sign = x < 0 ? '−' : '';
  const abs = Math.abs(x);
  let idx = PREFIXES.findIndex((p) => p.exp === Math.max(-12, Math.min(6, Math.floor(Math.log10(abs) / 3) * 3)));
  let digits = (abs / 10 ** PREFIXES[idx].exp).toPrecision(3);
  // 丸めで 1000 に届いたら(999.7 → 1.00e+3)次の接頭辞へ
  if (Number(digits) >= 1000 && idx < PREFIXES.length - 1) {
    idx += 1;
    digits = (abs / 10 ** PREFIXES[idx].exp).toPrecision(3);
  }
  if (digits.includes('e')) digits = (abs / 10 ** PREFIXES[idx].exp).toFixed(0); // M を超える大きな数
  return `${sign}${digits} ${PREFIXES[idx].sym}${unit}`;
}

// ---- 画面の定義(タブ・入力・答え) ----

export type CalcTabId = 'divider' | 'combine' | 'tau' | 'lc' | 'led';

/** 入力の単位と、選べる接頭辞(倍率)。 */
export type CalcUnit = 'V' | 'Ω' | 'F' | 'H' | 'A';

export interface ScaleOption {
  label: string;
  scale: number;
}

export const UNIT_SCALES: Readonly<Record<CalcUnit, readonly ScaleOption[]>> = {
  V: [{ label: 'V', scale: 1 }],
  Ω: [
    { label: 'Ω', scale: 1 },
    { label: 'kΩ', scale: 1e3 },
    { label: 'MΩ', scale: 1e6 },
  ],
  F: [
    { label: 'pF', scale: 1e-12 },
    { label: 'nF', scale: 1e-9 },
    { label: 'µF', scale: 1e-6 },
    { label: 'mF', scale: 1e-3 },
  ],
  H: [
    { label: 'mH', scale: 1e-3 },
    { label: 'H', scale: 1 },
  ],
  A: [
    { label: 'mA', scale: 1e-3 },
    { label: 'A', scale: 1 },
  ],
};

export interface CalcField {
  key: string;
  label: string;
  unit: CalcUnit;
  /** 初めの値(数と倍率)。 */
  num: string;
  scale: number;
  /** true なら 0 以下を受け付けない(抵抗・C・L・電流)。 */
  positive: boolean;
}

export interface CalcRow {
  label: string;
  value: string;
}

export interface CalcTab {
  id: CalcTabId;
  title: string;
  fields: readonly CalcField[];
  formula: string;
  /** 入力(SI)から答えの行。出せないときは理由の文。 */
  compute(v: Readonly<Record<string, number>>): CalcRow[] | string;
}

const ohm = (key: string, label: string, num: string, scale: number): CalcField => ({ key, label, unit: 'Ω', num, scale, positive: true });

export const CALC_TABS: readonly CalcTab[] = [
  {
    id: 'divider',
    title: '分圧',
    fields: [
      { key: 'vin', label: '入力', unit: 'V', num: '9', scale: 1, positive: false },
      ohm('r1', 'R1(上)', '1', 1e3),
      ohm('r2', 'R2(GND 側)', '2', 1e3),
    ],
    formula: '出力 = 入力 × R2 ÷ (R1 + R2)',
    compute: (v) => [{ label: '出力', value: formatSi(divider(v.vin, v.r1, v.r2), 'V') }],
  },
  {
    id: 'combine',
    title: '合成抵抗',
    fields: [ohm('r1', 'R1', '1', 1e3), ohm('r2', 'R2', '2', 1e3)],
    formula: '直列 = R1 + R2、並列 = R1 × R2 ÷ (R1 + R2)',
    compute: (v) => {
      const c = combine(v.r1, v.r2);
      return [
        { label: '直列', value: formatSi(c.series, 'Ω') },
        { label: '並列', value: formatSi(c.parallel, 'Ω') },
      ];
    },
  },
  {
    id: 'tau',
    title: '時定数',
    fields: [ohm('r', 'R', '10', 1e3), { key: 'c', label: 'C', unit: 'F', num: '100', scale: 1e-6, positive: true }],
    formula: 'τ = R × C(τ で 63% まで、5τ でほぼ落ち着く)',
    compute: (v) => {
      const t = timeConstant(v.r, v.c);
      return [
        { label: 'τ(63% まで)', value: formatSi(t.t63, 's') },
        { label: '5τ(ほぼ落ち着く)', value: formatSi(t.settle, 's') },
      ];
    },
  },
  {
    id: 'lc',
    title: 'LC の周期',
    fields: [
      { key: 'l', label: 'L', unit: 'H', num: '1', scale: 1, positive: true },
      { key: 'c', label: 'C', unit: 'F', num: '100', scale: 1e-6, positive: true },
    ],
    formula: '周期 = 2π√(L × C)、周波数 = 1 ÷ 周期',
    compute: (v) => {
      const p = lcPeriod(v.l, v.c);
      return [
        { label: '周期', value: formatSi(p.period, 's') },
        { label: '周波数', value: formatSi(p.freq, 'Hz') },
      ];
    },
  },
  {
    id: 'led',
    title: 'LED の抵抗',
    fields: [
      { key: 'v', label: '電池', unit: 'V', num: '9', scale: 1, positive: true },
      { key: 'vf', label: 'LED の電圧', unit: 'V', num: '2', scale: 1, positive: true },
      { key: 'i', label: '流す電流', unit: 'A', num: '10', scale: 1e-3, positive: true },
    ],
    formula: 'R = (電池 − LED の電圧) ÷ 電流',
    compute: (v) => {
      const led = ledResistor(v.v, v.vf, v.i);
      if (!led) return v.v > 0 && v.vf > 0 && v.v <= v.vf ? '電池の電圧が足りません(LED の電圧より高くする)' : '0 より大きい数を入れてください';
      return [
        { label: '抵抗', value: formatSi(led.r, 'Ω') },
        { label: '抵抗の電力', value: formatSi(led.power, 'W') },
      ];
    },
  },
];

/** 入力の文字と倍率から SI の値。数でない・正でなければいけない所が 0 以下なら null。 */
export function fieldValue(field: CalcField, num: string, scale: number): number | null {
  const text = num.trim();
  const x = Number(text);
  if (text === '' || !Number.isFinite(x)) return null;
  if (field.positive && !(x > 0)) return null;
  return x * scale;
}

/** タブの答え。入力のどれかが読めなければ理由の文。 */
export function calcResult(tab: CalcTab, inputs: Readonly<Record<string, { num: string; scale: number }>>): CalcRow[] | string {
  const values: Record<string, number> = {};
  for (const f of tab.fields) {
    const input = inputs[f.key] ?? { num: f.num, scale: f.scale };
    const v = fieldValue(f, input.num, input.scale);
    if (v === null) return `${f.label} に${f.positive ? ' 0 より大きい' : ''}数を入れてください`;
    values[f.key] = v;
  }
  return tab.compute(values);
}
