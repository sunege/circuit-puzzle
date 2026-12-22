// ワールドの絵(T371)。目次と見出しに置く。形は docs/spec/3.73-mock の W、色は styles/desk.css の .di-*。
import { deskKitIcon } from './deskIcons';
import { circle, fill, line, rect, svgOf } from './iconShapes';
import type { Shape } from './iconShapes';

const ICONS: Readonly<Record<number, () => Shape[]>> = {
  // 1 直流と時間: 電池
  1: () => [rect(8, 9, 24, 28, 'di-yellow di-edge', 3), rect(15, 4, 10, 5, 'di-metal di-edge', 1), line('M20 15 V23 M16 19 H24 M16 30 H24', 'di-line di-ink di-thick')],
  // 2 波の形を変える: コンデンサ(白い帯のあとに輪郭を重ねて、帯がはみ出して見えないようにする)
  2: () => [
    line('M15 30 V38 M25 30 V38', 'di-line di-dim'),
    rect(10, 5, 20, 26, 'di-hole', 4),
    rect(23, 5, 4, 26, 'di-board'),
    rect(10, 5, 20, 26, 'di-none di-edge', 4),
  ],
  // 3 コイル(巻線は少し斜め。両端の巻線をそのまま端子にする)
  3: () => [
    rect(6, 17, 28, 14, 'di-metal di-edge', 3),
    ...['M13 14 L9 34 H3', 'M19 14 L15 34', 'M25 14 L21 34', 'M37 14 H31 L27 34'].map((d) => line(d, 'di-line di-coil')),
  ],
  // 4 半導体: トランジスタ
  4: () => [line('M13 26 V38 M20 26 V38 M27 26 V38', 'di-line di-dim'), fill('M9 27 V16 a11 11 0 0 1 22 0 V27 Z', 'di-hole'), line('M14 20 H26', 'di-line di-light')],
  // 5 オペアンプ
  5: () => [line('M3 14 H9 M3 26 H9 M34 20 H39', 'di-line di-dim'), fill('M8 5 L35 20 L8 35 Z', 'di-pot'), line('M12 14 H17 M12 26 H17 M14.5 23.5 V28.5', 'di-line di-white')],
  // 6 調べる: 虫めがね
  6: () => [
    line('M25 25 L35 35', 'di-line di-handle'),
    circle(17, 17, 12, 'di-metal di-edge'),
    circle(17, 17, 8.5, 'di-lcd di-edge'),
    line('M12 17 Q14.5 11 17 17 T22 17', 'di-line di-ink'),
  ],
  // 7 増幅: メガホン
  7: () => [
    fill('M14 25 L17 35 H22 L20 25', 'di-metal'),
    fill('M6 14 H16 L31 6 V34 L16 26 H6 Z', 'di-red'),
    rect(3, 14, 7, 12, 'di-board di-edge', 2),
    line('M35 15 Q38 20 35 25', 'di-line di-thick'),
  ],
  // 8 論理: AND ゲート
  8: () => [line('M2 14 H10 M2 26 H10 M32 20 H39', 'di-line di-dim'), fill('M8 6 H19 a14 14 0 0 1 0 28 H8 Z', 'di-green')],
  // 9 電源アダプタ: AC アダプタ
  9: () => [
    line('M14 4 V11 M24 4 V11', 'di-line di-metalline'),
    rect(7, 10, 24, 20, 'di-hole di-edge', 4),
    line('M19 30 C19 38 33 38 35 30', 'di-line di-dim'),
    circle(19, 20, 3, 'di-green'),
  ],
  // 10 オーディオアンプ: スピーカー
  10: () => [
    rect(8, 3, 24, 34, 'di-wood di-edge', 3),
    circle(20, 12, 5, 'di-metal di-edge'),
    circle(20, 26, 8, 'di-hole di-edge'),
    circle(20, 26, 3, 'di-metal'),
  ],
  // 11 AM ラジオ
  11: () => [
    line('M10 12 L28 3', 'di-line di-dim'),
    rect(3, 12, 34, 23, 'di-pot di-edge', 4),
    circle(13, 23.5, 7, 'di-board di-edge'),
    rect(23, 17, 10, 5, 'di-lcd di-edge', 1),
    circle(25.5, 29, 2.2, 'di-yellow'),
    circle(31.5, 29, 2.2, 'di-yellow'),
  ],
  // 13 シンセサイザー 2: つまみ
  13: () => [circle(20, 21, 15, 'di-metal di-edge'), circle(20, 21, 10.5, 'di-accent di-edge'), line('M20 21 L26 14', 'di-line di-white di-thick')],
  // 14 エフェクター
  14: () => [
    rect(8, 3, 24, 34, 'di-red di-edge', 4),
    circle(15, 11, 3.2, 'di-board di-edge'),
    circle(25, 11, 3.2, 'di-board di-edge'),
    rect(12, 20, 16, 12, 'di-metal di-edge', 2),
  ],
  // 15 DC-DC コンバータ: IC
  15: () => [
    line('M9 12 V4 M16 12 V4 M24 12 V4 M31 12 V4 M9 28 V36 M16 28 V36 M24 28 V36 M31 28 V36', 'di-line di-metalline'),
    rect(5, 10, 30, 20, 'di-hole di-edge', 3),
    line('M22 13 L16 21 H20 L18 27 L25 18.5 H20.5 Z', 'di-yellow'),
  ],
};

/** ワールドの絵。12(シンセサイザー 1)は机のシンセのキットと同じ絵。知らない id は例外。 */
export function worldIcon(id: number): SVGSVGElement {
  if (id === 12) return deskKitIcon('desk-synth');
  const draw = ICONS[id];
  if (!draw) throw new Error(`ワールド ${id} の絵はありません`);
  return svgOf(`world-${id}`, draw);
}
