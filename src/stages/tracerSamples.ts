// カーブトレーサーのキット(T295)の回路 6 つ: 実験室の回路例の欄「カーブトレーサーのキット」。純粋なデータ。
// ①〜⑤ は トレーサー(直列 1 kΩ)の + に素子、素子のもう片方を GND。− は部品の中で GND につながるが、浮いて見えないよう ⏚ にも配線する。⑥ は トレーサーの中の仕組み。
import type { Extra } from './labSamples';
import { Builder, S15 } from './labSamples';
import type { LabSample } from './labSamples';
import type { TracerParams } from '../board/tracer';

/** 回路例の鍵。`tracer:<題>`(シンセの `kit:<題>` と重ならない) */
export const tracerKey = (title: string): string => `tracer:${title}`;

/** 観測時間 2 s・盤 15 × 13(⏚ は y = 12)。 */
function sample(title: string, note: string, b: Builder, graphMode: 'iv' | 'xy'): LabSample {
  return { title, note, graphMode, file: { format: 'circuit-puzzle/lab', version: 1, name: title, settings: { durationS: 2, ...S15 }, board: b.board() } };
}

const TWO: TracerParams = { mode: 'two', ohms: 1000 };
const NPN: TracerParams = { mode: 'npn', ohms: 1000 };

/** トレーサー (4,3): − (4,3)・+ (7,2)・B (7,4)。測定点は 1 つ以上要るので、OUT1 を + に置く(素子の電圧)。 */
const tracer = (params: TracerParams): Builder => new Builder().part('tracer', 4, 3, 0, { tracer: params }).wire([4, 3], [4, 12]).probe('OUT1', [7, 2]).without('OUT2', 'OUT3');

/** 2 端子の素子を + (7,2) に置き、もう片方 (9,2) を GND の行へ。 */
export function twoTerminal(type: 'resistor' | 'diode' | 'led' | 'zener', extra: Extra = {}): Builder {
  return tracer(TWO).part(type, 7, 2, 0, extra).wire([9, 2], [9, 12]);
}

/** トランジスタ: + → コレクタ、B → ベース、エミッタ → GND。 */
export function npnTracer(): Builder {
  return tracer(NPN)
    .part('npn', 9, 3, 0) // base (9,3)・collector (11,2)・emitter (11,4)
    .wire([7, 2], [11, 2])
    .wire([7, 4], [8, 4], [8, 3], [9, 3])
    .wire([11, 4], [11, 12]);
}

/** ⑥ 中の仕組み: 信号源(三角波 9 V・0.5 Hz)→ 1 kΩ → 電流計 → ダイオード → GND。OUT1 はダイオードの上。 */
export function insideTracer(): Builder {
  return new Builder()
    .part('acSource', 2, 8, 90, { params: { wave: 'triangle', amplitude: 9, hz: 0.5 } }) // pos (2,8)・neg (2,10)
    .part('resistor', 3, 3, 0, { value: 1000 })
    .part('ammeter', 6, 3, 0)
    .part('diode', 9, 3, 0)
    .wire([2, 10], [2, 12])
    .wire([2, 8], [2, 3], [3, 3])
    .wire([5, 3], [6, 3])
    .wire([8, 3], [9, 3])
    .wire([11, 3], [11, 12])
    .probe('OUT1', [9, 3])
    .without('OUT2', 'OUT3');
}

export const TRACER_SAMPLES: LabSample[] = [
  sample('抵抗はまっすぐ', '2.2 kΩ の抵抗は、電圧と電流が比例する直線。傾きが 1/R(オームの法則)。', twoTerminal('resistor', { value: 2200 }), 'iv'),
  sample('ダイオード', '0.7 V を超えると急に流れる。逆向き(マイナスの電圧)では流れない。', twoTerminal('diode'), 'iv'),
  sample('LED', '約 2 V から光り始める。ダイオードより右で立ち上がる。', twoTerminal('led'), 'iv'),
  sample('ツェナーダイオード', '逆向きに 5.1 V で流れ始める。この電圧が変わらないことを、定電圧の回路に使う。', twoTerminal('zener', { value: 5.1 }), 'iv'),
  sample('トランジスタ(NPN)', 'ベースの電流を 10 µA ずつ増やすと、コレクタの電流は 1 mA ずつ増える(β = 100)。平らな線の高さがベースの電流で決まる。', npnTracer(), 'iv'),
  sample('中の仕組み', '信号源 → 抵抗 → 電流計 → 素子。電圧(横)と電流(縦)を XY に描くと、トレーサーと同じ線になる。トレーサーはこれを中でやっている。', insideTracer(), 'xy'),
];
