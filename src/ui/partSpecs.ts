// 部品の簡易データシート(T122。純粋)。数値の文字はモデルの定数から作る。
import type { PartType } from '../board/model';
import { SPEAKER_OHMS } from '../board/speaker';
import { BURN_LIMITS } from '../stages/burn';
import {
  AMMETER_RESISTANCE,
  DIODE_ON_OHMS,
  DIODE_VF,
  GATE_OUT_OHMS,
  GATE_VDD,
  GATE_VTH,
  LED_ON_OHMS,
  LED_VF,
  MOS_GM,
  MOS_VTH,
  NPN_BETA,
  NPN_SAT_OHMS,
  NPN_VCE_SAT,
  OPAMP_GAIN,
  OPAMP_OUT_OHMS,
  MULTIPLIER_OUT_OHMS,
  MULTIPLIER_SCALE_V,
  OPAMP_VSAT,
  SOURCE_RESISTANCE,
  SWITCH_CLOSED_OHMS,
  SWITCH_OPEN_OHMS,
  ZENER_BREAKDOWN_OHMS,
} from '../sim/stamps';
import { KEYBOARD_GATE_OHMS, KEYBOARD_GATE_VOLTS } from '../sim/keyboard';
import { XF_COUPLING, XF_PRIMARY_H, XF_PRIMARY_OHMS } from '../sim/transformer';
import { DELAY_VALUES, TRANSFORMER_RATIOS } from '../board/eseries';

export interface SpecRow {
  label: string;
  value: string;
  note?: string;
}

export interface SpecCurve {
  title: string;
  xLabel: string;
  yLabel: string;
  x: [number, number];
  y: [number, number];
  lines: { label?: string; points: [number, number][] }[];
  limit?: { y: number; label: string };
}

export interface PartSpec {
  rows: SpecRow[];
  curve?: SpecCurve;
  /** 「実物では」の 1 行 */
  real?: string;
}

/** 抵抗値の文字(0.1 Ω 以上は Ω・kΩ・MΩ・GΩ、それより小さければ mΩ)。 */
export function ohmsText(ohms: number): string {
  if (ohms >= 1e9) return `${ohms / 1e9} GΩ`;
  if (ohms >= 1e6) return `${ohms / 1e6} MΩ`;
  if (ohms >= 1e3) return `${ohms / 1e3} kΩ`;
  if (ohms >= 0.1) return `${ohms} Ω`;
  return `${ohms * 1e3} mΩ`;
}

const volts = (v: number): string => `${v} V`;
const mA = (a: number): string => `${+(a * 1e3).toPrecision(6)} mA`;

const ideal: PartSpec = { rows: [{ label: '特性', value: '理想の部品', note: '耐圧・内部の抵抗はない' }] };
const resistorSpec: PartSpec = {
  rows: [{ label: '定格電力', value: `${BURN_LIMITS.resistorW} W`, note: `超えると焼ける(${BURN_LIMITS.windowS} 秒の平均)` }],
};

const GATE_REAL = '実物には、入力が変わってから出力が変わるまでに、数 ns〜数十 ns の遅れがあります。';
const gateSpec: PartSpec = {
  rows: [
    { label: '電源', value: volts(GATE_VDD), note: '中に入っている' },
    { label: 'しきい値', value: volts(GATE_VTH), note: 'これより上を 1' },
    { label: '出力', value: `0 V / ${volts(GATE_VDD)}`, note: `出力抵抗 ${ohmsText(GATE_OUT_OHMS)}` },
    { label: '入力電流', value: '0' },
    { label: '遅れ', value: 'なし' },
  ],
  curve: {
    title: '入力の電圧と 0/1(NOT の例)',
    xLabel: '入力 [V]',
    yLabel: '出力 [V]',
    x: [0, GATE_VDD],
    y: [0, GATE_VDD],
    lines: [
      {
        points: [
          [0, GATE_VDD],
          [GATE_VTH, GATE_VDD],
          [GATE_VTH, 0],
          [GATE_VDD, 0],
        ],
      },
    ],
  },
  real: GATE_REAL,
};
/** ラッチの集積回路(T382)。中がゲートなので、電気的な性能は論理ゲートと同じ。 */
const latchSpec = (...holds: SpecRow[]): PartSpec => ({
  rows: [...holds, ...gateSpec.rows],
  real: '実物の IC には電源と GND の端子が別にあり、1 つの IC に同じ回路がいくつか入っています。入力が変わってから出力が変わるまでに、わずかな遅れがあります。',
});

/** 電流 [mA] が上限に届く電圧まで(降下 vf・抵抗 ohms)の導通の線。 */
function conduction(vf: number, ohms: number, maxMa: number): [number, number][] {
  return [
    [0, 0],
    [vf, 0],
    [vf + (maxMa / 1e3) * ohms, maxMa],
  ];
}

/** NPN の C 電流–VCE。IB ごとに、飽和 (VCE − 0.2)/1 Ω → 能動 β·IB。 */
function npnLine(ibMa: number): { label: string; points: [number, number][] } {
  const ic = NPN_BETA * ibMa;
  return {
    label: `IB ${ibMa} mA`,
    points: [
      [0, 0],
      [NPN_VCE_SAT, 0],
      [NPN_VCE_SAT + (ic / 1e3) * NPN_SAT_OHMS, ic],
      [5, ic],
    ],
  };
}

const npnCurve = (note: string): SpecCurve => ({
  title: note,
  xLabel: 'VCE [V]',
  yLabel: 'IC [mA]',
  x: [0, 5],
  y: [0, 40],
  lines: [0.1, 0.2, 0.3].map(npnLine),
});

const bipolarRows = (vbe: string): SpecRow[] => [
  { label: '電流増幅率 hFE(β)', value: `${NPN_BETA}` },
  { label: vbe, value: volts(DIODE_VF) },
  { label: 'VCE(sat)', value: volts(NPN_VCE_SAT) },
  { label: '最大ベース電流', value: mA(BURN_LIMITS.baseA), note: '超えると焼ける' },
  { label: '最大コレクタ電流', value: mA(BURN_LIMITS.collectorA), note: '超えると焼ける' },
];
const BIPOLAR_REAL = 'hFE は同じ型でも 100〜400 ほどばらつき、温度でも変わります。小さなトランジスタの最大コレクタ電流は 100〜150 mA ほどです。';

const fetRows = (vth: string): SpecRow[] => [
  { label: 'しきい値電圧 Vth', value: volts(MOS_VTH), note: vth },
  { label: '相互コンダクタンス gm', value: `${MOS_GM} A/V` },
  { label: 'オン抵抗', value: ohmsText(1 / MOS_GM) },
  { label: 'ゲート電流', value: '0' },
  { label: '最大ドレイン電流', value: `${BURN_LIMITS.fetA} A`, note: '超えると焼ける' },
];
const FET_REAL = 'しきい値は 1〜3 V ほどでばらつきます。ゲートに電流はほとんど流れませんが、静電気に弱い部品です。';
const fetLimit = { y: BURN_LIMITS.fetA, label: `${BURN_LIMITS.fetA} A(焼ける)` };

export const PART_SPECS: Partial<Record<PartType, PartSpec>> = {
  battery: { rows: [{ label: '内部抵抗', value: ohmsText(SOURCE_RESISTANCE) }] },
  acSource: {
    rows: [
      { label: '内部抵抗', value: ohmsText(SOURCE_RESISTANCE) },
      { label: '周波数', value: '0.01 Hz〜100 kHz', note: '実験室' },
    ],
  },
  resistor: resistorSpec,
  pot: resistorSpec,
  capacitor: ideal,
  varcap: ideal,
  inductor: ideal,
  switch: {
    rows: [
      { label: '閉じたとき', value: ohmsText(SWITCH_CLOSED_OHMS) },
      { label: '開いたとき', value: ohmsText(SWITCH_OPEN_OHMS) },
    ],
  },
  spdt: {
    rows: [
      { label: '閉じたとき', value: ohmsText(SWITCH_CLOSED_OHMS) },
      { label: '開いたとき', value: ohmsText(SWITCH_OPEN_OHMS) },
    ],
  },
  speaker: {
    rows: [
      { label: '抵抗', value: ohmsText(SPEAKER_OHMS) },
      { label: '許される電力', value: `${BURN_LIMITS.resistorW} W`, note: `超えると焼ける(${BURN_LIMITS.windowS} 秒の平均)` },
    ],
  },
  ammeter: { rows: [{ label: '内部抵抗', value: ohmsText(AMMETER_RESISTANCE) }] },
  diode: {
    rows: [
      { label: '順方向電圧 Vf', value: volts(DIODE_VF) },
      { label: 'オン抵抗', value: ohmsText(DIODE_ON_OHMS) },
      { label: '逆方向', value: '流れない', note: '壊れない' },
    ],
    curve: {
      title: '電流と電圧',
      xLabel: '電圧 [V]',
      yLabel: '電流 [mA]',
      x: [0, 1.5],
      y: [0, 50],
      lines: [{ points: conduction(DIODE_VF, DIODE_ON_OHMS, 50) }],
    },
    real: '実物のシリコンダイオードは、流れる電流によって 0.6〜0.8 V と少しずつ変わります。逆向きに大きな電圧をかけると壊れます。',
  },
  led: {
    rows: [
      { label: '順方向電圧 Vf', value: volts(LED_VF) },
      { label: 'オン抵抗', value: ohmsText(LED_ON_OHMS) },
      { label: '使う電流の目安', value: '5〜20 mA' },
      { label: '最大電流', value: mA(BURN_LIMITS.ledA), note: '超えると焼ける' },
    ],
    curve: {
      title: '電流と電圧',
      xLabel: '電圧 [V]',
      yLabel: '電流 [mA]',
      x: [0, 3],
      y: [0, 50],
      lines: [{ points: conduction(LED_VF, LED_ON_OHMS, 50) }],
      limit: { y: BURN_LIMITS.ledA * 1e3, label: `${mA(BURN_LIMITS.ledA)}(焼ける)` },
    },
    real: '色で下がる電圧が違います(赤は約 2 V、青や白は約 3 V)。',
  },
  zener: {
    rows: [
      { label: '降伏電圧', value: '値', note: '交換で選ぶ' },
      { label: '降伏時の抵抗', value: ohmsText(ZENER_BREAKDOWN_OHMS) },
      { label: '順方向', value: volts(DIODE_VF) },
    ],
    curve: {
      title: '電流と電圧(5.1 V の例)',
      xLabel: '電圧 [V]',
      yLabel: '電流 [mA]',
      x: [-7, 1.5],
      y: [-50, 50],
      lines: [
        {
          points: [
            [-5.1 - (50 / 1e3) * ZENER_BREAKDOWN_OHMS, -50],
            [-5.1, 0],
            [DIODE_VF, 0],
            [DIODE_VF + (50 / 1e3) * DIODE_ON_OHMS, 50],
          ],
        },
      ],
    },
    real: '降伏電圧には ±5% ほどのばらつきがあり、使える電力(0.5 W など)も決まっています。',
  },
  npn: {
    rows: bipolarRows('VBE'),
    curve: npnCurve('コレクタ電流と VCE'),
    real: BIPOLAR_REAL,
  },
  pnp: {
    rows: bipolarRows('VEB'),
    curve: npnCurve('NPN と同じ形で、電圧と電流の向きが逆'),
    real: BIPOLAR_REAL,
  },
  nmos: {
    rows: fetRows(''),
    curve: {
      title: 'ドレイン電流と VGS',
      xLabel: 'VGS [V]',
      yLabel: 'ID [A]',
      x: [0, 5],
      y: [0, 3],
      lines: [
        {
          points: [
            [0, 0],
            [MOS_VTH, 0],
            [5, MOS_GM * (5 - MOS_VTH)],
          ],
        },
      ],
      limit: fetLimit,
    },
    real: FET_REAL,
  },
  pmos: {
    rows: fetRows(`VGS が −${MOS_VTH} V より低いと流れる`),
    curve: {
      title: 'FET(N)と同じ形で、電圧と電流の向きが逆',
      xLabel: '−VGS [V]',
      yLabel: '−ID [A]',
      x: [0, 5],
      y: [0, 3],
      lines: [
        {
          points: [
            [0, 0],
            [MOS_VTH, 0],
            [5, MOS_GM * (5 - MOS_VTH)],
          ],
        },
      ],
      limit: fetLimit,
    },
    real: FET_REAL,
  },
  opamp: {
    rows: [
      { label: '増幅率(開ループ)', value: `${OPAMP_GAIN} 倍`, note: `${20 * Math.log10(OPAMP_GAIN)} dB` },
      { label: '出力', value: `−${OPAMP_VSAT}〜+${OPAMP_VSAT} V`, note: '電源は中に入っているとみなす' },
      { label: '入力電流', value: '0' },
      { label: '出力抵抗', value: ohmsText(OPAMP_OUT_OHMS) },
      { label: '出力の電流', value: `${BURN_LIMITS.opampOutA * 1e3} mA まで`, note: '超えると焼ける' },
      { label: '周波数による低下', value: 'なし' },
    ],
    curve: {
      title: '出力と入力の差',
      xLabel: 'V₊ − V₋ [µV]',
      yLabel: '出力 [V]',
      x: [-200, 200],
      y: [-10, 10],
      lines: [
        {
          points: [
            [-200, -OPAMP_VSAT],
            [(-OPAMP_VSAT / OPAMP_GAIN) * 1e6, -OPAMP_VSAT],
            [(OPAMP_VSAT / OPAMP_GAIN) * 1e6, OPAMP_VSAT],
            [200, OPAMP_VSAT],
          ],
        },
      ],
    },
    real: '実物は電源の電圧より少し内側までしか出力できず、周波数が上がると増幅できる倍率が下がります。',
  },
  gateAnd: gateSpec,
  gateOr: gateSpec,
  gateNot: gateSpec,
  gateNand: gateSpec,
  gateNor: gateSpec,
  gateXor: gateSpec,
  srLatch: latchSpec({ label: '覚える間', value: 'S̄ も R̄ も 1', note: '電源を入れたときは Q = 0' }, { label: 'S̄ も R̄ も 0', value: 'Q も Q̄ も 1', note: 'ふつうは使わない' }),
  dLatch: latchSpec({ label: '覚える間', value: 'G が 0', note: 'G が 1 の間は Q = D' }),
  dFlipFlop: latchSpec({ label: '覚える時', value: 'CK が 1 → 0', note: 'ほかの間は Q が変わらない' }),
  multiplier: {
    rows: [
      { label: '式', value: `X × Y ÷ ${MULTIPLIER_SCALE_V} V`, note: 'OUT = X × Y ÷ 10(X・Y は GND に対する電圧 [V])' },
      { label: '出力', value: `−${OPAMP_VSAT}〜+${OPAMP_VSAT} V`, note: '電源は中に入っているとみなす' },
      { label: '出力抵抗', value: ohmsText(MULTIPLIER_OUT_OHMS) },
      { label: '入力電流', value: '0' },
      { label: '出力の電流', value: `${BURN_LIMITS.opampOutA * 1e3} mA まで`, note: '超えると焼ける' },
      { label: '遅れ', value: '1 ステップ', note: '計算は 1 ステップ前の入力で決まる' },
    ],
    real: '実物のアナログ乗算器(IC)は、入力の範囲が決まっていて、直流の誤差(オフセット)や周波数による低下があります。',
  },
  delay: {
    rows: [
      { label: '式', value: 'OUT = IN(t − τ)', note: 'τ は遅れの長さ。τ より前は 0 V' },
      { label: '遅れの長さ τ', value: DELAY_VALUES.map((v) => `${v * 1000} ms`).join('・') },
      { label: '出力', value: `−${OPAMP_VSAT}〜+${OPAMP_VSAT} V`, note: '電源は中に入っているとみなす' },
      { label: '出力抵抗', value: ohmsText(OPAMP_OUT_OHMS) },
      { label: '入力電流', value: '0' },
      { label: '出力の電流', value: `${BURN_LIMITS.opampOutA * 1e3} mA まで`, note: '超えると焼ける' },
      { label: '丸め', value: '計算の刻みの整数倍', note: '遅れは計算の刻みの整数倍に丸める' },
    ],
    real: '実物の BBD は、遅らせるほど高い音が減り、ざらつきも入ります。',
  },
  keyboard: {
    rows: [
      { label: '音', value: '±5 V', note: '内部抵抗 0.1 Ω。波の形は設定で選ぶ' },
      { label: '高さ', value: '平均律(A4 = 440 Hz)', note: '1 音ずつ。後から押した鍵が優先' },
      { label: '押していない間', value: '直前の高さで鳴る', note: '音を消すのはゲートと乗算器の役目' },
      { label: 'ゲート', value: `押している間 ${KEYBOARD_GATE_VOLTS} V・離すと 0 V`, note: `内部抵抗 ${ohmsText(KEYBOARD_GATE_OHMS)}` },
      { label: '測定', value: '「測定で押す音」を観測時間の 60 % まで押す', note: '設定で選ぶ。初めは A4 = 440 Hz' },
    ],
    real: '実物のシンセの鍵盤は、鍵の位置を電圧に変えて発振器(VCO)に渡し、押している間だけゲートの電圧を出します。',
  },
  tracer: {
    rows: [
      { label: '掃く電圧', value: '± 10 V の三角波(1 往復)', note: '2 端子。トランジスタは 0〜10 V の山を 5 回' },
      { label: '直列の抵抗', value: `${ohmsText(1000)}(〜10 mA)・${ohmsText(100)}(〜100 mA)`, note: '設定で選ぶ。100 Ω では LED が焼けることがある' },
      { label: 'B', value: 'ベース電流 10〜50 µA(5 段)', note: 'トランジスタのとき。つながなくても電圧が決まる(100 MΩ)' },
      { label: '−', value: 'GND につながっている', note: '素子のもう一方を GND につなぐ' },
    ],
  },
  transformer: {
    rows: [
      { label: '巻数比', value: 'n : 1', note: `一次 : 二次。n は ${TRANSFORMER_RATIOS.join('・')}` },
      { label: '一次のインダクタンス', value: `${XF_PRIMARY_H} H`, note: `二次は ${XF_PRIMARY_H} H / n²` },
      { label: '結合係数', value: `${XF_COUPLING}` },
      { label: '巻線抵抗', value: `一次 ${ohmsText(XF_PRIMARY_OHMS)}`, note: `二次は ${ohmsText(XF_PRIMARY_OHMS)} / n²` },
      { label: '直流', value: '通らない', note: `直流をつなぐと ${XF_PRIMARY_H / XF_PRIMARY_OHMS} 秒ほどで二次は 0 V になる` },
    ],
    real: '実物は扱える電力(VA)が決まっていて、周波数が低すぎると鉄心が飽和して電流が急に増えます。',
  },
};
