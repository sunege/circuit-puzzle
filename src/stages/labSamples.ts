// 実験室の見本の回路(T97): 授業の導入で 1 タップで開ける、よく使う回路。純粋なデータ。
import type { BoardState, PlacedPart, Rot, SwitchTiming } from '../board/model';
import type { PenParams } from '../board/pen';
import type { TracerParams } from '../board/tracer';
import type { LabFile } from '../game/labFile';
import type { SourceParams } from '../sim/types';
import type { GraphMode } from '../ui/labView';
import type { LabSettings } from './lab';

export interface LabSample {
  title: string;
  /** 1〜2 行の見どころ */
  note: string;
  file: LabFile;
  /** 開いたときのグラフの種類(T295。省略は今のまま)。 */
  graphMode?: GraphMode;
  /** 開いたとき XY の「縦横をそろえる」をオンにするか(T300。省略はオフ)。 */
  xySquare?: boolean;
}

export type Pt = readonly [number, number];
export type Extra = { value?: number; setting?: number; params?: SourceParams; timing?: SwitchTiming; tracer?: TracerParams; pen?: PenParams };

/** 部品と配線を短く書くための組み立て(id は並びの順に p1・w1…)。 */
export class Builder {
  private readonly parts: PlacedPart[] = [];
  private readonly wires: BoardState['wires'] = [];
  private readonly moves: Record<string, { x: number; y: number }> = {};
  private off: string[] = [];

  part(type: PlacedPart['type'], x: number, y: number, rot: Rot, extra: Extra = {}): this {
    this.parts.push({ id: `p${this.parts.length + 1}`, type, x, y, rot, ...extra });
    return this;
  }

  /** 点列を順に結ぶ(隣どうしが 1 本の配線)。 */
  wire(...pts: Pt[]): this {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      this.wires.push({ id: `w${this.wires.length + 1}`, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
    }
    return this;
  }

  /** 測定点 label を p に動かす。 */
  probe(label: string, p: Pt): this {
    this.moves[label] = { x: p[0], y: p[1] };
    return this;
  }

  /** 使わない測定点を消す。 */
  without(...labels: string[]): this {
    this.off = labels;
    return this;
  }

  board(): BoardState {
    const b: BoardState = { parts: this.parts, wires: this.wires, markerOff: this.off };
    if (Object.keys(this.moves).length > 0) b.markerMoves = this.moves;
    return b;
  }
}

export const S15: Omit<LabSettings, 'durationS'> = { cols: 15, rows: 13 };

function sample(title: string, note: string, durationS: number, b: Builder): LabSample {
  return { title, note, file: { format: 'circuit-puzzle/lab', version: 1, name: title, settings: { durationS, ...S15 }, board: b.board() } };
}

const square = (low: number, high: number, hz: number): SourceParams => ({ wave: 'square', amplitude: (high - low) / 2, hz, offset: (high + low) / 2 });

/** 入力 → R → (C で GND)。OUT1 = 入力、OUT2 = 出力(コンデンサの電圧)。 */
function rc(src: SourceParams, ohms: number, farads: number): Builder {
  return new Builder()
    .part('acSource', 2, 8, 90, { params: src })
    .part('resistor', 4, 3, 90, { value: ohms })
    .part('capacitor', 8, 8, 90, { value: farads })
    .wire([2, 10], [2, 12])
    .wire([2, 8], [2, 3], [4, 3], [12, 3])
    .wire([4, 5], [4, 8], [8, 8], [12, 8])
    .wire([8, 10], [8, 12])
    .without('OUT3');
}

export const LAB_SAMPLES: LabSample[] = [
  sample(
    '分圧',
    '9 V を 10 kΩ と 20 kΩ で分けると、真ん中の電圧は 9 × 20 / (10 + 20) = 6 V。',
    1,
    new Builder()
      .part('battery', 2, 8, 90, { value: 9 })
      .part('resistor', 6, 3, 90, { value: 10000 })
      .part('resistor', 6, 7, 90, { value: 20000 })
      .wire([2, 10], [2, 12])
      .wire([2, 8], [2, 3], [6, 3])
      .wire([6, 5], [6, 7])
      .wire([6, 5], [9, 5], [9, 3], [12, 3])
      .wire([6, 9], [6, 12])
      .without('OUT2', 'OUT3'),
  ),
  sample(
    'コンデンサの充電と放電',
    '入力が 9 V になるとコンデンサの電圧(OUT2)はゆっくり上がり、0 V になるとゆっくり下がる。',
    5,
    rc(square(0, 9, 0.5), 10000, 0.000022),
  ),
  sample('RC ローパス', '入力(OUT1)の方形波の角が、出力(OUT2)ではなまる。1 kΩ と 100 nF なら 0.1 ms ほどで充電する。', 0.01, rc(square(0, 5, 1000), 1000, 1e-7)),
  sample(
    '半波整流と平滑',
    '交流(OUT2)の + の側だけがダイオードを通り、コンデンサが電圧を保って、出力(OUT1)は小さな波のある直流に近づく。',
    0.5,
    new Builder()
      .part('acSource', 2, 8, 90, { params: { amplitude: 6, hz: 10 } })
      .part('diode', 4, 3, 0)
      .part('capacitor', 8, 3, 90, { value: 0.001 })
      .part('resistor', 10, 3, 90, { value: 1000 })
      .wire([2, 10], [2, 12])
      .wire([2, 8], [2, 3], [4, 3])
      .wire([6, 3], [8, 3], [10, 3], [12, 3])
      .wire([8, 5], [8, 12])
      .wire([10, 5], [10, 12])
      .probe('OUT2', [2, 3])
      .without('OUT3'),
  ),
  sample(
    'LC の振動',
    'スイッチを入れると、コイルとコンデンサの間でエネルギーが行き来して、電圧が行ったり来たりしながら静まる。',
    0.1,
    new Builder()
      .part('battery', 2, 8, 90, { value: 9 })
      .part('switch', 4, 3, 0, { timing: { start: 1, flips: [] } })
      .part('resistor', 6, 3, 0, { value: 10 })
      .part('inductor', 8, 3, 0, { value: 0.1 })
      .part('capacitor', 10, 3, 90, { value: 0.00001 })
      .wire([2, 10], [2, 12])
      .wire([2, 8], [2, 3], [4, 3])
      .wire([10, 3], [12, 3])
      .wire([10, 5], [10, 12])
      .without('OUT2', 'OUT3'),
  ),
  sample(
    'LED と電流制限',
    'LED は電圧がほぼ一定(約 2 V)。残りは 680 Ω にかかり、流れる電流が決まる。',
    1,
    new Builder()
      .part('battery', 2, 8, 90, { value: 9 })
      .part('resistor', 4, 3, 0, { value: 680 })
      .part('led', 8, 3, 90)
      .wire([2, 10], [2, 12])
      .wire([2, 8], [2, 3], [4, 3])
      .wire([6, 3], [8, 3], [12, 3])
      .wire([8, 5], [8, 12])
      .without('OUT2', 'OUT3'),
  ),
  sample(
    'トランジスタのスイッチ',
    '小さな入力(OUT2)が 5 V のとき、トランジスタが ON になって出力(OUT1)がほぼ 0 V に落ちる。',
    2,
    new Builder()
      .part('battery', 2, 8, 90, { value: 9 })
      .part('acSource', 6, 10, 90, { params: square(0, 5, 1) })
      .part('resistor', 6, 7, 0, { value: 10000 })
      .part('npn', 8, 7, 0)
      .part('resistor', 8, 4, 0, { value: 1000 })
      .wire([2, 10], [2, 12])
      .wire([6, 10], [6, 7])
      .wire([10, 8], [10, 12])
      .wire([2, 8], [2, 4], [8, 4])
      .wire([10, 4], [10, 6], [11, 6])
      .probe('OUT1', [11, 6])
      .probe('OUT2', [6, 7])
      .without('OUT3'),
  ),
  sample(
    'エミッタ接地増幅',
    '入力(OUT2)の 0.2 V の揺れが、出力(OUT1)では大きな揺れになる。上下は逆になる。',
    1,
    new Builder()
      .part('battery', 2, 8, 90, { value: 9 })
      .part('acSource', 6, 10, 90, { params: { amplitude: 0.2, hz: 10, offset: 1.55 } })
      .part('resistor', 11, 8, 90, { value: 10000 })
      .part('npn', 7, 7, 0)
      .part('resistor', 9, 9, 90, { value: 1000 })
      .part('resistor', 9, 3, 90, { value: 4700 })
      .part('capacitor', 9, 6, 0, { value: 0.00001 })
      .wire([2, 10], [2, 12])
      .wire([6, 10], [6, 7], [7, 7])
      .wire([9, 8], [9, 9])
      .wire([9, 11], [9, 12])
      .wire([2, 8], [2, 3], [9, 3])
      .wire([9, 5], [9, 6])
      .wire([11, 6], [11, 8])
      .wire([11, 10], [11, 12])
      .probe('OUT1', [11, 8])
      .probe('OUT2', [6, 7])
      .without('OUT3'),
  ),
  sample(
    '非反転増幅',
    'オペアンプと 2 本の抵抗で、入力(OUT2)をきっかり 3 倍にした波(OUT1)が出る。',
    1,
    new Builder()
      .part('acSource', 6, 10, 90, { params: { amplitude: 1, hz: 5 } })
      .part('opamp', 6, 6, 0)
      .part('resistor', 7, 3, 0, { value: 2000 })
      .part('resistor', 4, 5, 90, { value: 1000 })
      .wire([6, 10], [6, 7])
      .wire([6, 5], [6, 3], [7, 3])
      .wire([9, 3], [9, 6], [11, 6])
      .wire([6, 5], [4, 5])
      .wire([4, 7], [4, 12])
      .probe('OUT1', [11, 6])
      .probe('OUT2', [6, 7])
      .without('OUT3'),
  ),
  sample(
    '無安定マルチバイブレータ',
    '電池だけなのに、2 つのトランジスタが交互に ON になって、コレクタ(OUT1・OUT2)が方形波で入れ替わる。',
    5,
    new Builder()
      .part('battery', 0, 8, 90, { value: 9 })
      .part('npn', 2, 8, 0)
      .part('npn', 8, 8, 0)
      .part('resistor', 4, 3, 90, { value: 1000 })
      .part('resistor', 10, 3, 90, { value: 1000 })
      .part('resistor', 2, 3, 90, { value: 47000 })
      .part('resistor', 8, 3, 90, { value: 47000 })
      .part('capacitor', 4, 6, 0, { value: 0.00001 })
      .part('capacitor', 8, 10, 180, { value: 0.00001 })
      .wire([0, 10], [0, 12])
      .wire([0, 8], [0, 3], [10, 3])
      .wire([4, 5], [4, 7])
      .wire([10, 5], [10, 7])
      .wire([2, 5], [2, 8])
      .wire([8, 5], [8, 8])
      .wire([4, 9], [4, 12])
      .wire([10, 9], [10, 12])
      .wire([6, 6], [6, 8], [8, 8])
      .wire([10, 7], [11, 7], [11, 10], [8, 10])
      .wire([6, 10], [2, 10], [2, 8])
      .probe('OUT1', [11, 7])
      .probe('OUT2', [4, 7])
      .without('OUT3'),
  ),
];
