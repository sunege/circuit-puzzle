/** 10ⁿ を掛けたあと有効数字 3 桁へ丸めて、浮動小数の誤差(4.7000000000000004e-5 など)を消す。 */
function scaled(base: number, exp: number): number {
  return Number((base * 10 ** exp).toPrecision(3));
}

const E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
const E6 = [10, 15, 22, 33, 47, 68];

/** 抵抗: E24 × 10ⁿ、10 Ω〜1 MΩ(両端含む)。121 個。 */
export const RESISTOR_VALUES: readonly number[] = [
  ...[0, 1, 2, 3, 4].flatMap((n) => E24.map((b) => scaled(b, n))),
  1e6,
];

/** コンデンサ: E6 × 10ⁿ、0.1 µF〜1000 µF(両端含む)。単位 F。25 個。 */
export const CAPACITOR_VALUES: readonly number[] = [
  ...[-8, -7, -6, -5].flatMap((n) => E6.map((b) => scaled(b, n))),
  1e-3,
];

/** 実験室のコンデンサ(T92): E6 × 10ⁿ、1 nF〜1000 µF。CAPACITOR_VALUES を含む。単位 F。37 個。 */
export const LAB_CAPACITOR_VALUES: readonly number[] = [...[-10, -9].flatMap((n) => E6.map((b) => scaled(b, n))), ...CAPACITOR_VALUES];

/** インダクタ: E6 × 10ⁿ、1 mH〜10 H(両端含む)。単位 H。25 個(T44)。 */
export const INDUCTOR_VALUES: readonly number[] = [
  ...[-4, -3, -2, -1].flatMap((n) => E6.map((b) => scaled(b, n))),
  10,
];

/** ツェナーの降伏電圧: 3.3・4.7・5.1・6.2 V(T46)。 */
export const ZENER_VALUES: readonly number[] = [3.3, 4.7, 5.1, 6.2];

/** 電池: 1.5 / 3 / 5 / 9 V。 */
export const BATTERY_VALUES: readonly number[] = [1.5, 3, 5, 9];

/** 可変抵抗の全体の抵抗: 1 kΩ・10 kΩ・100 kΩ(T45)。 */
export const POT_VALUES: readonly number[] = [1000, 10000, 100000];

/** 可変コンデンサの最大の容量: 1・10・100・1000 µF。単位 F(T45)。 */
export const VARCAP_VALUES: readonly number[] = [1e-6, 1e-5, 1e-4, 1e-3];

/** 遅延の IC の遅れの長さ [s](響き用 20〜50 ms・全域通過用 2・5 ms・エコー用 100〜500 ms。T247)。 */
export const DELAY_VALUES: readonly number[] = [0.002, 0.005, 0.01, 0.02, 0.03, 0.04, 0.05, 0.1, 0.2, 0.3, 0.5];

/** トランスの巻数比 n(一次 : 二次 = n : 1。T189)。既定 10。 */
export const TRANSFORMER_RATIOS: readonly number[] = [1, 2, 5, 10, 20];
