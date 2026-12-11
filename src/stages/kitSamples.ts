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
 * フィルタ部分(面 96 のサレン・キーのローパス)を (dx, dy) ずらして足す。入力は (12,6)、出力は (3,7)(ずらす前)。
 * ⏚ へ下ろす 2 本の配線は groundY の行まで届かせる。
 */
export function addFilter(b: Builder, dx: number, dy: number, groundY: number, k: FilterKnobs): Builder {
  const p = (x: number, y: number): [number, number] => [x + dx, y + dy];
  return b
    .part('resistor', ...p(10, 6), 0, { value: FILTER.r1 })
    .part('resistor', ...p(8, 6), 0, { value: FILTER.r2 })
    .part('capacitor', ...p(8, 6), 90, { value: FILTER.c2 })
    .part('opamp', ...p(6, 7), 180)
    .part('resistor', ...p(7, 8), 90, { value: 10000 })
    .part('resistor', ...p(3, 7), 90, { value: FILTER.rf })
    .part('varcap', ...p(5, 3), 0, { value: 1e-6, setting: k.cutoff })
    .part('pot', ...p(4, 9), 90, { value: 10000, setting: k.reso })
    .wire(p(8, 6), p(6, 6))
    .wire(p(8, 8), [8 + dx, groundY])
    .wire(p(7, 10), [7 + dx, groundY])
    .wire(p(6, 8), p(7, 8))
    .wire(p(10, 6), p(10, 3), p(7, 3))
    .wire(p(5, 3), p(3, 3), p(3, 7))
    .wire(p(3, 9), p(4, 9))
    .wire(p(5, 10), p(6, 10), p(6, 8));
}

/** 2. フィルタのシンセ: 分圧 → フィルタ → 乗算器(ゲートで通す)→ OUT。盤 21 × 15(⏚ は y = 14)。 */
export function filterSynth(k: FilterKnobs = FILTER_KNOBS): Builder {
  const b = new Builder()
    .part('keyboard', 19, 10, 180, { params: key() }) // com (19,10)・音 (16,11)・ゲート (16,9)
    .part('resistor', 16, 11, 180, { value: FILTER.rt }) // 音 → N (14,11)
    .part('resistor', 14, 11, 90, { value: FILTER.rb }) // N → ⏚
    .part('multiplier', 5, 2, 0) // x (5,1)・y (5,3)・出力 (8,2)
    .wire([19, 10], [19, 14])
    .wire([14, 13], [14, 14])
    .wire([14, 11], [14, 8], [12, 8])
    .wire([16, 9], [16, 4], [4, 4], [4, 3], [5, 3]) // ゲート → 乗算器の y
    .wire([3, 5], [3, 1], [5, 1]); // フィルタの出力 → 乗算器の x
  return addFilter(b, 0, 2, 14, k).probe('OUT1', [8, 2]).without('OUT2', 'OUT3');
}

export interface FullKnobs extends FilterKnobs {
  /** 余韻の長さ: 可変コンデンサ 10 µF(1〜10 µF)の位置。大きいほど長い。 */
  release: number;
}
export const FULL_KNOBS: FullKnobs = { cutoff: 0.3, reso: 0.5, release: 0.7 };
/** 3 のフィルタの入りの分圧。出力が乗算器で ÷ 10 V されるので、2 より大きく取る。 */
const FULL = { rt: 1000, rb: 2200 };

/** 3. フルセットのシンセ。盤 27 × 19(⏚ は y = 18)。 */
export function fullSynth(k: FullKnobs = FULL_KNOBS): Builder {
  const b = new Builder()
    // 鍵盤(右の上)。音 → 分圧 → フィルタ、ゲート → 上を回って左下の ADSR へ
    .part('keyboard', 26, 5, 180, { params: key() }) // com (26,5)・音 (23,6)・ゲート (23,4)
    .part('resistor', 23, 6, 180, { value: FULL.rt }) // 音 → N (21,6)
    .part('resistor', 21, 6, 90, { value: FULL.rb }) // N → ⏚
    .wire([26, 5], [26, 18])
    .wire([21, 8], [21, 18])
    .wire([23, 4], [23, 1], [3, 1], [3, 12], [5, 12])
    // ADSR(面 101)。ゲートの 100 Ω は鍵盤が持っているので要らない。離すと逆向きのとげが出ないよう、ダイオードで切り離す
    .part('diode', 5, 12, 0) // ゲート → G (7,12)
    .part('resistor', 7, 16, 0, { value: 10000 })
    .part('capacitor', 9, 14, 90, { value: 2.2e-5 })
    .part('varcap', 9, 16, 90, { value: 1e-5, setting: k.release })
    .part('resistor', 12, 16, 90, { value: 10000 })
    .wire([7, 12], [7, 16])
    .wire([7, 14], [9, 14])
    .wire([9, 16], [12, 16])
    .wire([12, 16], [12, 10], [9, 10]) // ENV → 乗算器の下の入力
    // 乗算器: 上の入力にフィルタの出力
    .part('multiplier', 9, 9, 180) // x (9,10)・y (9,8)・出力 (6,9)
    .wire([12, 7], [9, 7], [9, 8]);
  return addFilter(b, 9, 0, 18, k).probe('OUT1', [6, 9]).without('OUT2', 'OUT3');
}

export const KIT_SAMPLES: LabSample[] = [
  sample('いちばん小さなシンセ', '押している間だけ、乗算器がゲートで音を通す。波の形を変えると音色が変わる。つまみは音量。押す・離すの瞬間のプツッというノイズは、ゲートが一瞬で切り替わるから。ゲートをなだらかにする回路(ヒント: 抵抗とコンデンサ)を足すと消える。', { cols: 15, rows: 13 }, smallestSynth()),
  sample('フィルタのシンセ', '押している間だけ、乗算器がゲートで音を通す。弾きながらつまみを回すと音が変わる。押す・離すの瞬間のプツッというノイズは、ゲートが一瞬で切り替わるから。ゲートをなだらかにする回路(ヒント: 抵抗とコンデンサ)を足すと消える。', { cols: 21, rows: 15 }, filterSynth()),
  sample('フルセットのシンセ', '押すとポーンと立ち上がり、離すと消える。シンセの基本の形。', { cols: 27, rows: 19 }, fullSynth()),
];
