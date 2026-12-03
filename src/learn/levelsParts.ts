// 高さの図の、段の間の素子の置き場所(T182、純粋)。縦の線の真ん中に、縦向きで置く。
import type { LevelPart } from './types';

/** 記号の倍率(盤の記号の 0.7 倍)。短い間は 0.5 倍まで縮める。 */
export const PART_SCALE = 0.7;
export const PART_SCALE_MIN = 0.5;
/** 記号の本体の上下に残す線の長さ */
const PAD = 4;

/** 記号の局所座標(端子 a が原点、b が (80, 0))での、本体の範囲と、横(局所 y)への張り出し。 */
interface Spec {
  b0: number; // 本体(リードを除く)の x の範囲
  b1: number;
  yMin: number; // 負の側の張り出し(LED の光の矢印は −27)
  yMax: number;
}
const SPECS: Record<LevelPart, Spec> = {
  battery: { b0: 18, b1: 48, yMin: -13, yMax: 13 },
  resistor: { b0: 16, b1: 64, yMin: -9, yMax: 9 },
  diode: { b0: 28, b1: 52, yMin: -13, yMax: 13 },
  led: { b0: 28, b1: 52, yMin: -27, yMax: 13 },
  zener: { b0: 28, b1: 59, yMin: -18, yMax: 18 },
  box: { b0: -20, b1: 20, yMin: -20, yMax: 20 }, // 盤の 1 マス(40)の四角
};

/** 記号の名前(読み上げ用)。 */
export const PART_NAME: Record<LevelPart, string> = {
  battery: '電池',
  resistor: '抵抗',
  diode: 'ダイオード',
  led: 'LED',
  zener: 'ツェナーダイオード',
  box: '箱',
};

export interface PlacedPart {
  type: LevelPart;
  x: number; // 縦の線の x
  y: number; // 縦の線の真ん中
  k: number; // 倍率
  rot: 0 | 90 | 270; // 高い側が上: 電池・ダイオード・LED はアノード(a)が上 = 90、ツェナーはカソード(b)が上 = 270
  c: number; // 本体の真ん中の局所 x
  b0: number; // 本体の範囲(局所 x)
  b1: number;
  half: number; // 本体の長さの半分(画面の px)
  left: number; // 縦の線から左・右への張り出し(画面の px)
  right: number;
}

/**
 * 縦の線(x、y1 → y2)の間に素子を置く。本体と上下の余白が入らなければ null。
 * LED の光の矢印は右へ出す(左の段の名前の文字に近づかないように)。文字は矢印を含めた幅でずらす。
 */
export function placePart(type: LevelPart, x: number, y1: number, y2: number): PlacedPart | null {
  const sp = SPECS[type];
  const k = Math.min(PART_SCALE, (Math.abs(y2 - y1) - 2 * PAD) / (sp.b1 - sp.b0));
  if (k < PART_SCALE_MIN - 1e-9) return null;
  // rot 90 の局所 y は画面の −x(局所 y が負 = 右)、rot 270 は +x
  const rot = type === 'box' ? 0 : type === 'zener' ? 270 : 90;
  const neg = -sp.yMin * k;
  const pos = sp.yMax * k;
  const rightIs = rot === 270 ? pos : neg;
  const leftIs = rot === 270 ? neg : pos;
  return {
    type,
    x,
    y: (y1 + y2) / 2,
    k,
    rot,
    c: (sp.b0 + sp.b1) / 2,
    b0: sp.b0,
    b1: sp.b1,
    half: ((sp.b1 - sp.b0) * k) / 2,
    left: leftIs,
    right: rightIs,
  };
}
