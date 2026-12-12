// お絵かきのキット(T300)の回路 9 つ: 実験室の回路例の欄「お絵かきのキット」。純粋なデータ。
// ①〜⑦ はペン(4 周)の X・Y を回路に通して OUT1(横)・OUT2(縦)へ。⑧⑨ はペンなしで、信号源だけで絵を描く。
// ペンは (3,5): − (3,5)・X (6,4)・Y (6,6)。− は部品の中で GND につながるが、浮いて見えないよう ⏚ にも配線する。
import { PEN_PRESETS } from '../board/pen';
import type { PenParams } from '../board/pen';
import { Builder, S15 } from './labSamples';
import type { LabSample } from './labSamples';

/** 回路例の鍵。`pen:<題>`(シンセの `kit:<題>`・トレーサーの `tracer:<題>` と重ならない) */
export const penKey = (title: string): string => `pen:${title}`;

/** 観測時間 2 s・盤 15 × 13(⏚ は y = 12)。開くと XY・縦横をそろえる(ペンがない ⑧⑨ でも)。 */
function sample(title: string, note: string, b: Builder): LabSample {
  return { title, note, graphMode: 'xy', xySquare: true, file: { format: 'circuit-puzzle/lab', version: 1, name: title, settings: { durationS: 2, ...S15 }, board: b.board() } };
}

/** 見本の絵を 4 周で描くペン。 */
function penParams(name: string): PenParams {
  const preset = PEN_PRESETS.find((p) => p.name === name);
  if (!preset) throw new Error(`penSamples: 見本の絵 ${name} がありません`);
  return { points: preset.points.map(([x, y]): [number, number] => [x, y]), loops: 4 };
}

const pen = (name: string): Builder => new Builder().part('pen', 3, 5, 0, { pen: penParams(name) }).wire([3, 5], [3, 12]);

/** ① X を OUT1(12,3)、Y を OUT2(12,8)へそのまま。②〜⑦ の土台に使うときは、使う側だけ配線する。 */
const xDirect = (b: Builder): Builder => b.wire([6, 4], [6, 3], [12, 3]);
const yDirect = (b: Builder): Builder => b.wire([6, 6], [6, 8], [12, 8]);

/** ② 半分にする: X・Y それぞれ 1 kΩ + 1 kΩ の分圧。 */
function halve(): Builder {
  return pen('家')
    .part('resistor', 12, 4, 90, { value: 1000 }) // X: (12,4)-(12,6)・(12,7)-(12,9)
    .part('resistor', 12, 7, 90, { value: 1000 })
    .part('resistor', 9, 6, 90, { value: 1000 }) // Y: (9,6)-(9,8)・(9,9)-(9,11)
    .part('resistor', 9, 9, 90, { value: 1000 })
    .wire([6, 4], [12, 4])
    .wire([12, 6], [12, 7])
    .wire([12, 9], [12, 12])
    .wire([6, 6], [9, 6])
    .wire([9, 8], [9, 9])
    .wire([9, 11], [9, 12])
    .probe('OUT1', [12, 6])
    .probe('OUT2', [9, 8])
    .without('OUT3');
}

/** ③ 左右を反転: X を反転増幅(10 kΩ・10 kΩ)。Y はそのまま。オペアンプ (10,5): − (10,4)・+ (10,6)・out (13,5)。 */
function flip(): Builder {
  return yDirect(
    pen('旗')
      .part('resistor', 7, 4, 0, { value: 10000 }) // 入力抵抗 (7,4)-(9,4)
      .part('opamp', 10, 5, 0)
      .part('resistor', 10, 3, 0, { value: 10000 }) // 帰還抵抗 (10,3)-(12,3)
      .wire([6, 4], [7, 4])
      .wire([9, 4], [10, 4], [10, 3])
      .wire([12, 3], [13, 3], [13, 5])
      .wire([10, 6], [10, 12]),
  ).without('OUT3');
}

/** ④ 上へずらす: Y に電池 1.5 V を直列(+ 側が OUT2。負荷 10 kΩ)。X はそのまま。 */
function lift(): Builder {
  return xDirect(
    pen('魚')
      .part('battery', 9, 5, 90, { value: 1.5 }) // + (9,5)・− (9,7)
      .part('resistor', 11, 5, 90, { value: 10000 })
      .wire([6, 6], [6, 7], [9, 7])
      .wire([9, 5], [11, 5])
      .wire([11, 7], [11, 12])
      .probe('OUT2', [9, 5]),
  ).without('OUT3');
}

/** ⑤ 角を丸める: X・Y それぞれ RC(1 kΩ・10 µF)。 */
function round(): Builder {
  return pen('四角')
    .part('resistor', 7, 3, 0, { value: 1000 })
    .part('capacitor', 12, 3, 90, { value: 0.00001 })
    .part('resistor', 7, 7, 0, { value: 1000 })
    .part('capacitor', 10, 7, 90, { value: 0.00001 })
    .wire([6, 4], [6, 3], [7, 3])
    .wire([9, 3], [12, 3])
    .wire([12, 5], [12, 12])
    .wire([6, 6], [6, 7], [7, 7])
    .wire([9, 7], [10, 7])
    .wire([10, 9], [10, 12])
    .probe('OUT2', [10, 7])
    .without('OUT3');
}

/** ⑥ 斜めにする: OUT2 = X と Y を 10 kΩ 2 本で足した点((X + Y) / 2)。OUT1 は X。 */
function slant(): Builder {
  return xDirect(
    pen('四角')
      .part('resistor', 8, 5, 0, { value: 10000 })
      .part('resistor', 8, 7, 0, { value: 10000 })
      .wire([6, 4], [6, 5], [8, 5])
      .wire([6, 6], [6, 7], [8, 7])
      .wire([10, 5], [10, 7])
      .probe('OUT2', [10, 6]),
  ).without('OUT3');
}

/** ⑦ 頭を切る: Y を 1 kΩ → ダイオード → GND。OUT2 はダイオードの上(0.7 V で止まる)。X はそのまま。 */
function clip(): Builder {
  return xDirect(
    pen('星')
      .part('resistor', 7, 7, 0, { value: 1000 })
      .part('diode', 9, 7, 0)
      .wire([6, 6], [6, 7], [7, 7])
      .wire([11, 7], [11, 12])
      .probe('OUT2', [9, 7]),
  ).without('OUT3');
}

/** ⑧ リサージュ: 信号源 2 つ(正弦波 4 V・1 Hz と 2 Hz)。OUT1 を横、OUT2 を縦に。 */
function lissajous(): Builder {
  return new Builder()
    .part('acSource', 2, 8, 90, { params: { wave: 'sine', amplitude: 4, hz: 1 } }) // + (2,8)・− (2,10)
    .part('acSource', 4, 8, 90, { params: { wave: 'sine', amplitude: 4, hz: 2 } })
    .wire([2, 10], [2, 12])
    .wire([4, 10], [4, 12])
    .wire([2, 8], [2, 3], [12, 3])
    .wire([4, 8], [12, 8])
    .without('OUT3');
}

/** ⑨ 円を描く: 信号源(正弦波 4 V・1.59 Hz)→ 電流計 → 1 kΩ → 100 µF → GND。OUT1 は C の上。横 OUT1・縦 電流1。 */
function circle(): Builder {
  return new Builder()
    .part('acSource', 2, 8, 90, { params: { wave: 'sine', amplitude: 4, hz: 1.59 } })
    .part('ammeter', 3, 3, 0)
    .part('resistor', 6, 3, 0, { value: 1000 })
    .part('capacitor', 9, 3, 90, { value: 0.0001 })
    .wire([2, 10], [2, 12])
    .wire([2, 8], [2, 3], [3, 3])
    .wire([5, 3], [6, 3])
    .wire([8, 3], [9, 3])
    .wire([9, 5], [9, 12])
    .probe('OUT1', [9, 3])
    .without('OUT2', 'OUT3');
}

export const PEN_SAMPLES: LabSample[] = [
  sample('ペンの絵をそのまま', 'ペンの X を OUT1(横)、Y を OUT2(縦)へつなぐと、描いた星がそのまま XY に出る。', xDirect(yDirect(pen('星'))).without('OUT3')),
  sample('半分にする', 'X・Y それぞれ 1 kΩ + 1 kΩ の分圧。電圧が半分になるので、絵も半分の大きさになる(灰色が元の絵)。', halve()),
  sample('左右を反転', 'X を反転増幅(10 kΩ・10 kΩ)に通すと、電圧の + と − が入れ替わって絵が左右逆になる。Y はそのまま。', flip()),
  sample('上へずらす', 'Y に 1.5 V の電池を直列につなぐと、すべての電圧が 1.5 V 上がって、絵が上へずれる。', lift()),
  sample('角を丸める', 'X・Y それぞれ RC(1 kΩ・10 µF)に通すと、角がなまって丸くなる。C を大きくする・周を増やすと、もっと丸くなる。', round()),
  sample('斜めにする', 'OUT2 を X と Y を 10 kΩ 2 本で足した点((X + Y)/2)にすると、縦の動きに横の動きが混ざって絵が斜めになる。', slant()),
  sample('頭を切る', 'Y を 1 kΩ → ダイオード → GND に通すと、OUT2 は 0.7 V で止まって、星の頭が切れる。', clip()),
  sample('リサージュ', '1 Hz と 2 Hz の信号源を横と縦に。周波数の比が 1 : 2 なら、8 の字になる。', lissajous()),
  sample('円を描く', 'C の電圧(横)と電流(縦)は 90° ずれる。周波数が 1/(2πRC) だと、縦横の大きさがそろって円になる。', circle()),
];
