// シンセのキット(T286)の完成品の回路 3 つ: 実験室の回路例の欄「シンセのキット」。純粋なデータ。
// 鍵盤の音(±5 V)を測定点 1(OUT1)で受ける(1・2 は乗算器でゲートを掛けて、離すと消える。スピーカーは置かない。その場で鳴らす物差しは測定点 1 が 5 V。T284)。
import { DEFAULT_KEYBOARD_PARAMS } from '../board/keyboard';
import { Builder } from './labSamples';
import type { LabSample } from './labSamples';
import type { SourceParams } from '../sim/types';
import type { LabSettings } from './lab';

/** 回路例の鍵。`kit:<題>` */
export const kitKey = (title: string): string => `kit:${title}`;

/** 観測 0.5 s・音響モード・刻み 2e-5 s(面 101 と同じ)・音量の基準 5 V(測定点 1 の物差し)。 */
const settings = (cols: number, rows: number): LabSettings => ({ durationS: 0.5, cols, rows, dtS: 2e-5, mode: 'audio', soundScaleV: 5 });

function sample(title: string, note: string, size: { cols: number; rows: number }, b: Builder): LabSample {
  return { title, note, file: { format: 'circuit-puzzle/lab', version: 1, name: title, settings: settings(size.cols, size.rows), board: b.board() } };
}

/** 鍵盤の設定(のこぎり波・A4)。回路ごとに別の物を渡す。 */
const key = (): SourceParams => ({ ...DEFAULT_KEYBOARD_PARAMS });

/** 1. いちばん小さなシンセ: 鍵盤の音 × ゲート(乗算器)→ 可変抵抗(音量)→ OUT。押している間だけ鳴る。 */
export function smallestSynth(volume = 0.4): Builder {
  return new Builder()
    .part('keyboard', 2, 3, 0, { params: key() }) // com (2,3)・音 (5,2)・ゲート (5,4)
    .part('multiplier', 7, 3, 0) // x (7,2)・y (7,4)・出力 (10,3)
    .part('pot', 11, 3, 90, { value: 10000, setting: volume }) // a (11,3)・b (11,5)・w (12,4)
    .wire([2, 3], [2, 12])
    .wire([5, 2], [7, 2])
    .wire([5, 4], [7, 4])
    .wire([10, 3], [11, 3])
    .wire([11, 5], [11, 12])
    .probe('OUT1', [12, 4])
    .without('OUT2', 'OUT3');
}

export interface FilterKnobs {
  /** 帰りのコンデンサ(可変コンデンサ 1 µF = 0.1〜1 µF)の位置。大きいほど容量が増えてカットオフが下がり、共振が強まる。 */
  cutoff: number;
  /** 帰りの可変抵抗 10 kΩ(レゾナンス)の中点。大きいほどクセが強い。 */
  reso: number;
}
export const FILTER_KNOBS: FilterKnobs = { cutoff: 0.3, reso: 0.5 };
/** フィルタの固定の値と、入りの分圧(音 → rt → N → rb → ⏚)。 */
const FILTER = { r1: 220, r2: 220, c2: 1e-6, rf: 5600, rt: 1000, rb: 1000 };

/**
 * フィルタ部分(面 96 のサレン・キーのローパス)を足す。左の (x, y) が入力、右の (x + 11, y − 1) が出力。
 * ⏚ へ下ろす 2 本の配線は groundY の行まで届かせる。
 */
export function addFilter(b: Builder, x: number, y: number, groundY: number, k: FilterKnobs): Builder {
  const p = (dx: number, dy: number): [number, number] => [x + dx, y + dy];
  return b
    .part('resistor', ...p(0, 0), 0, { value: FILTER.r1 })
    .part('resistor', ...p(2, 0), 0, { value: FILTER.r2 })
    .part('capacitor', ...p(4, 0), 90, { value: FILTER.c2 })
    .part('opamp', ...p(7, -1), 0) // − (7,−2)・+ (7,0)・出力 (10,−1)
    .part('resistor', ...p(6, 1), 90, { value: 10000 }) // − → ⏚
    .part('pot', ...p(7, -5), 0, { value: 10000, setting: k.reso }) // a (7,−5)・w (8,−6)
    .part('resistor', ...p(8, -6), 0, { value: FILTER.rf })
    .part('varcap', ...p(4, -8), 0, { value: 1e-6, setting: k.cutoff })
    .wire(p(4, 0), p(7, 0))
    .wire(p(4, 2), [x + 4, groundY])
    .wire(p(7, -2), p(6, -2), p(6, 1))
    .wire(p(6, 3), [x + 6, groundY])
    .wire(p(7, -2), p(7, -5))
    .wire(p(10, -6), p(10, -1), p(11, -1))
    .wire(p(2, 0), p(2, -8), p(4, -8))
    .wire(p(6, -8), p(11, -8), p(11, -1));
}

/** 2. フィルタのシンセ: 分圧 → フィルタ → 乗算器(ゲートで通す)→ OUT。左から右へ流れる。盤 21 × 15(⏚ は y = 14)。 */
export function filterSynth(k: FilterKnobs = FILTER_KNOBS): Builder {
  const b = new Builder()
    .part('keyboard', 0, 10, 0, { params: key() }) // com (0,10)・音 (3,9)・ゲート (3,11)
    .part('resistor', 3, 9, 0, { value: FILTER.rt }) // 音 → N (5,9)
    .part('resistor', 5, 9, 90, { value: FILTER.rb }) // N → ⏚
    .part('multiplier', 17, 9, 0) // x (17,8)・y (17,10)・出力 (20,9)
    .wire([0, 10], [0, 14])
    .wire([5, 11], [5, 14])
    .wire([3, 11], [3, 13], [17, 13], [17, 10]) // ゲート → 乗算器の y
    .wire([16, 8], [17, 8]) // フィルタの出力 → 乗算器の x
    .wire([20, 9], [20, 6]); // 盤の右端なので、OUT1 の札が乗算器にかからない所まで上げる
  return addFilter(b, 5, 9, 14, k).probe('OUT1', [20, 6]).without('OUT2', 'OUT3');
}

export interface FullKnobs extends FilterKnobs {
  /** 余韻の長さ: 可変コンデンサ 10 µF(1〜10 µF)の位置。大きいほど長い。 */
  release: number;
}
export const FULL_KNOBS: FullKnobs = { cutoff: 0.3, reso: 0.5, release: 0.7 };
/** 3 のフィルタの入りの分圧。出力が乗算器で ÷ 10 V されるので、2 より大きく取る。 */
const FULL = { rt: 1000, rb: 2200 };

/** 3. フルセットのシンセ。上の段が 音 → フィルタ、下の段が ゲート → ADSR で、右の乗算器で合わさる。盤 27 × 19(⏚ は y = 18)。 */
export function fullSynth(k: FullKnobs = FULL_KNOBS): Builder {
  const b = new Builder()
    // 鍵盤(左)。音 → 分圧 → フィルタ、ゲート → 下の ADSR へ
    .part('keyboard', 1, 10, 0, { params: key() }) // com (1,10)・音 (4,9)・ゲート (4,11)
    .part('resistor', 6, 9, 0, { value: FULL.rt }) // 音 → N (10,9)
    .part('resistor', 10, 9, 90, { value: FULL.rb }) // N → ⏚
    .wire([1, 10], [1, 18])
    .wire([4, 9], [6, 9])
    .wire([8, 9], [10, 9])
    .wire([10, 11], [10, 18])
    // ADSR(面 101)。ゲートの 100 Ω は鍵盤が持っているので要らない。離すと逆向きのとげが出ないよう、ダイオードで切り離す
    .part('diode', 4, 11, 90) // ゲート → G (4,13)
    .part('capacitor', 4, 13, 0, { value: 2.2e-5 })
    .part('resistor', 4, 15, 0, { value: 10000 }) // G → ENV (6,15)
    .part('varcap', 6, 16, 90, { value: 1e-5, setting: k.release })
    .part('resistor', 8, 16, 90, { value: 10000 })
    .wire([4, 13], [4, 15])
    .wire([6, 13], [6, 15], [6, 16])
    .wire([6, 15], [8, 15], [8, 16])
    .wire([8, 15], [22, 15], [22, 10]) // ENV → 乗算器の y
    .part('multiplier', 22, 9, 0) // x (22,8)・y (22,10)・出力 (25,9)
    .wire([21, 8], [22, 8]); // フィルタの出力 → 乗算器の x
  return addFilter(b, 10, 9, 18, k).probe('OUT1', [25, 9]).without('OUT2', 'OUT3');
}

export const KIT_SAMPLES: LabSample[] = [
  sample('いちばん小さなシンセ', '押している間だけ、乗算器がゲートで音を通す。波の形を変えると音色が変わる。つまみは音量。押す・離すの瞬間のプツッというノイズは、ゲートが一瞬で切り替わるから。ゲートをなだらかにする回路(ヒント: 抵抗とコンデンサ)を足すと消える。', { cols: 15, rows: 13 }, smallestSynth()),
  sample('フィルタのシンセ', '押している間だけ、乗算器がゲートで音を通す。弾きながらつまみを回すと音が変わる。押す・離すの瞬間のプツッというノイズは、ゲートが一瞬で切り替わるから。ゲートをなだらかにする回路(ヒント: 抵抗とコンデンサ)を足すと消える。', { cols: 21, rows: 15 }, filterSynth()),
  sample('フルセットのシンセ', '押すとポーンと立ち上がり、離すと消える。シンセの基本の形。', { cols: 27, rows: 19 }, fullSynth()),
];
