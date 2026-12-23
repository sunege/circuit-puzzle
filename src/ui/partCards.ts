import type { PartType } from '../board/model';
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { PART_DEBUT_STAGE } from '../game/economy';
import { SPEAKER_OHMS } from '../board/speaker';
import { readProbe, sampleUniform } from '../sim/probe';
import type { Probe } from '../sim/probe';
import { simulate } from '../sim/transient';
import type { GateOp, Netlist } from '../sim/types';
import { getStage } from '../stages';
import { displayNo, nextStageId } from '../stages/worlds';
import { DELAY_CARD } from './partCardDelay';
import { KEYBOARD_CARD } from './partCardKeyboard';
import { PEN_CARD } from './partCardPen';

/** 部品カードの中の小さな波形。シミュレータでその場で解く。 */
export interface DemoSpec {
  netlist: Netlist;
  durationS: number;
  dt?: number;
  probe: Probe;
  /** 比べるための 2 本目(薄い線。T189 のトランスの一次)。同じ目盛りで描く */
  ref?: Probe;
  caption: string;
}

export interface PartCard {
  lead: string;
  points: string[];
  demo?: DemoSpec;
}

/** 論理ゲートのカードの共通の一文(面の番号は表示の番号。id 64・67 が NAND を組んだ面) */
const GATE_INSIDE = `中はステージ ${displayNo(64)}・${displayNo(67)} で作った回路。電源は中に入っている。`;

/** 論理ゲートのデモ: A = 0/5 V・0.5 Hz、B = 1 Hz の方形波を入れた出力 */
function gateDemo(op: GateOp, caption: string): DemoSpec {
  const square = (id: string, pos: number, hz: number): Netlist['elements'][number] => ({
    kind: 'acSource',
    id,
    pos,
    neg: 0,
    amplitude: 2.5,
    offset: 2.5,
    hz,
    wave: 'square',
  });
  return {
    netlist: {
      nodeCount: 4,
      elements: [square('A', 1, 0.5), square('B', 2, 1), { kind: 'gate', id: 'G', op, inputs: op === 'not' ? [1] : [1, 2], out: 3 }],
    },
    durationS: 2,
    probe: { kind: 'voltage', node: 3 },
    caption,
  };
}

export const PART_CARDS: Record<PartType, PartCard> = {
  battery: {
    lead: '決まった電圧を出し続ける電源。',
    points: ['端子は + と −。− を GND に、+ から回路へつなぐ。', '電圧は 1.5・3・5・9 V。', 'OUT は電圧を測るだけで、電流は流れない。'],
  },
  resistor: {
    lead: '電流を流れにくくする部品。',
    points: [
      '電流 = 電圧 ÷ 抵抗。',
      '一列(直列)につなぐと足し算、並べて両端どうしをつなぐ(並列)と小さくなる。',
      '2 本を一列にすると、つなぎ目に電圧を分けて出せる(分圧)。',
    ],
  },
  capacitor: {
    lead: '電気をためる部品。電圧はゆっくりしか変わらない。',
    points: [
      '抵抗を通して充電すると、抵抗 × 容量(秒)で最後の電圧の約 63% に届く。',
      '速い変化は通し、変わらない電圧(直流)は通さない。',
    ],
    demo: {
      netlist: {
        nodeCount: 3,
        elements: [
          { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
          { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 10_000 },
          { kind: 'capacitor', id: 'C', a: 2, b: 0, farads: 100e-6 },
        ],
      },
      durationS: 3,
      probe: { kind: 'voltage', node: 2 },
      caption: '10 kΩ × 100 µF = 1 秒で約 63%',
    },
  },
  inductor: {
    lead: '電流の急な変化を嫌う部品(コイル)。',
    points: [
      'スイッチを入れても、電流はインダクタンス ÷ 抵抗(秒)の速さでしか増えない。',
      '流れている電流を急に切ると、大きな電圧(火花)が出る。',
    ],
    demo: {
      netlist: {
        nodeCount: 3,
        elements: [
          { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
          { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 100 },
          { kind: 'inductor', id: 'L', a: 2, b: 0, henries: 10 },
        ],
      },
      durationS: 0.5,
      probe: { kind: 'current', elementId: 'L' },
      caption: '10 H ÷ 100 Ω = 0.1 秒',
    },
  },
  pot: {
    lead: '抵抗の途中に 3 本目の端子(中点 w)がある部品。',
    points: ['両端を電源と GND に、w から分けた電圧を取り出す。', '置いたあと「調整」で w の位置を変える。'],
  },
  varcap: {
    lead: '容量を「調整」で変えられるコンデンサ。',
    points: ['最大の容量の 1/10〜最大のあいだで変えられる。'],
  },
  switch: {
    lead: '回路をつないだり切ったりする部品。',
    points: ['閉じているときだけ電流が通る。', '開け閉めする時刻は、ステージで決まっているか、「タイミング」で決める。グラフの縦の点線で分かる。'],
  },
  spdt: {
    lead: '左の端子を、右の 2 つの端子のどちらかにつなぎ替える部品。',
    points: ['最初は上側、決めた時刻に下側へ切り替わる。時刻は、ステージで決まっているか、「タイミング」で決める。'],
  },
  diode: {
    lead: '記号の ▶ の向きにだけ電流を通す部品。',
    points: ['通すときに約 0.7 V 下がる。', '交流の片側の半分だけを通せる(整流)。'],
    demo: {
      netlist: {
        nodeCount: 3,
        elements: [
          { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 5, hz: 1 },
          { kind: 'diode', id: 'D', anode: 1, cathode: 2 },
          { kind: 'resistor', id: 'R', a: 2, b: 0, ohms: 1000 },
        ],
      },
      durationS: 2,
      probe: { kind: 'voltage', node: 2 },
      caption: '正の半分だけが残る',
    },
  },
  led: {
    lead: '光るダイオード。',
    points: ['約 2 V を使って光る。電流が多いほど明るい(20 mA で最大)。', '抵抗と一列にして電流を決める。'],
  },
  zener: {
    lead: '逆向きにつなぐと、決まった電圧より上がらないダイオード。',
    points: ['カソード(線の側)を + 側に向けてつなぐ。', '値は上がらない電圧(降伏電圧)。'],
    demo: {
      netlist: {
        nodeCount: 3,
        elements: [
          { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 9, hz: 1 },
          { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 470 },
          { kind: 'zener', id: 'Z', anode: 0, cathode: 2, vz: 5.1 },
        ],
      },
      durationS: 2,
      probe: { kind: 'voltage', node: 2 },
      caption: '上は 5.1 V で止まる',
    },
  },
  npn: {
    lead: 'ベースに少し電流を流すと、コレクタからエミッタへ大きな電流(約 100 倍)を流す部品(トランジスタ)。',
    points: ['電気で開け閉めできるスイッチになる。', '半分だけ開けて使うと、小さな揺れを大きくできる(増幅)。'],
  },
  pnp: {
    lead: 'NPN の逆。ベースをエミッタより 0.7 V 低くすると、エミッタからコレクタへ流れる部品(トランジスタ)。',
    points: ['エミッタを電源の + 側につなぐと、上側のスイッチになる(ベースを下げると出力に電源が出る)。', 'NPN と組むと、上下に押し引きして出せる(プッシュプル)。'],
    demo: {
      // 上側のスイッチ: エミッタ = 5 V、入力 0/5 V の方形波 → 10 kΩ → ベース、コレクタ → 1 kΩ → GND
      netlist: {
        nodeCount: 5,
        elements: [
          { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
          { kind: 'acSource', id: 'S', pos: 2, neg: 0, amplitude: 2.5, offset: 2.5, hz: 1, wave: 'square' },
          { kind: 'resistor', id: 'Rb', a: 2, b: 3, ohms: 10_000 },
          { kind: 'pnp', id: 'Q', base: 3, collector: 4, emitter: 1 },
          { kind: 'resistor', id: 'Rc', a: 4, b: 0, ohms: 1000 },
        ],
      },
      durationS: 2,
      probe: { kind: 'voltage', node: 4 },
      caption: '入力が 0 V の間だけ、出力に約 5 V',
    },
  },
  nmos: {
    lead: 'ゲートの電圧で開け閉めするスイッチ(FET)。ゲートには電流が流れない。',
    points: [
      'ゲートをソースより 2 V 以上高くすると、ドレインとソースの間がつながる(約 1 Ω)。',
      'ソースを GND につなぐと、下側のスイッチになる。',
      'FET(P)と組むと、0 V と電源の電圧だけを出す論理回路(CMOS)になる。',
    ],
    demo: {
      // 下側のスイッチ: 5 V → 1 kΩ → ドレイン、ゲート = 0/5 V の方形波、ソース = GND
      netlist: {
        nodeCount: 4,
        elements: [
          { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
          { kind: 'acSource', id: 'S', pos: 3, neg: 0, amplitude: 2.5, offset: 2.5, hz: 1, wave: 'square' },
          { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 1000 },
          { kind: 'nmos', id: 'M', gate: 3, drain: 2, source: 0 },
        ],
      },
      durationS: 2,
      probe: { kind: 'voltage', node: 2 },
      caption: 'ゲートが 5 V の間だけ、ドレインが 0 V',
    },
  },
  pmos: {
    lead: 'ゲートの電圧で開け閉めするスイッチ(FET の P)。ゲートには電流が流れない。',
    points: [
      'FET(N)の逆。ゲートをソースより 2 V 以上低くすると、ソースとドレインの間がつながる。',
      'ソースを電源の + 側につなぐと、上側のスイッチになる。',
      'FET(N)と上下に組むと、入力の逆を出す(CMOS の NOT)。',
    ],
    demo: {
      // 上側のスイッチ: ソース = 5 V、ゲート = 0/5 V の方形波、ドレイン → 1 kΩ → GND
      netlist: {
        nodeCount: 4,
        elements: [
          { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 5 },
          { kind: 'acSource', id: 'S', pos: 3, neg: 0, amplitude: 2.5, offset: 2.5, hz: 1, wave: 'square' },
          { kind: 'pmos', id: 'M', gate: 3, drain: 2, source: 1 },
          { kind: 'resistor', id: 'R', a: 2, b: 0, ohms: 1000 },
        ],
      },
      durationS: 2,
      probe: { kind: 'voltage', node: 2 },
      caption: 'ゲートが 0 V の間だけ、出力に約 5 V',
    },
  },
  opamp: {
    lead: '+ と − の電圧の差を、とても大きくして出す部品(オペアンプ)。',
    points: ['出力は ±9 V まで。', '出力を抵抗で − に戻すと、+ と − が等しくなるように出力が動く(倍率を決められる)。'],
  },
  gateAnd: {
    lead: 'A と B が両方 1(高い電圧)のときだけ 5 V、それ以外は 0 V を出す部品(AND)。',
    points: ['両方 1 のときだけ 1。', '入力は 2.5 V より高いと 1。入力に電流は流れない。'],
    demo: gateDemo('and', 'A・B が両方 5 V の間だけ、出力が 5 V'),
  },
  gateOr: {
    lead: 'A と B のどちらかが 1(高い電圧)なら 5 V、両方 0 なら 0 V を出す部品(OR)。',
    points: ['どちらかが 1 なら 1。', '入力は 2.5 V より高いと 1。入力に電流は流れない。'],
    demo: gateDemo('or', 'A・B の少なくとも一方が 5 V の間、出力が 5 V'),
  },
  gateNot: {
    lead: '入力が 0 なら 5 V、1(高い電圧)なら 0 V を出す部品(NOT)。入力は 1 本。',
    points: ['入力と逆の値を出す。', '入力は 2.5 V より高いと 1。入力に電流は流れない。'],
    demo: gateDemo('not', 'A が 0 V の間だけ、出力が 5 V'),
  },
  gateNor: {
    lead: 'A と B が両方 0 のときだけ 5 V、どちらかが 1 なら 0 V を出す部品(NOR)。',
    points: ['両方 0 のときだけ 1。', '入力は 2.5 V より高いと 1。入力に電流は流れない。'],
    demo: gateDemo('nor', 'A・B が両方 0 V の間だけ、出力が 5 V'),
  },
  gateNand: {
    lead: 'A と B が両方 1(高い電圧)のときだけ 0 V、それ以外は 5 V を出す部品(NAND)。',
    points: [
      GATE_INSIDE,
      '入力は 2.5 V より高いと 1。入力に電流は流れず、つないでいない入力は 0。',
      'NAND をいくつか組み合わせると、どんな論理でも作れる。',
    ],
    demo: gateDemo('nand', 'A・B が両方 5 V の間だけ、出力が 0 V'),
  },
  gateXor: {
    lead: 'A と B が違うときだけ 5 V、同じなら 0 V を出す部品(XOR)。',
    points: [GATE_INSIDE, '入力は 2.5 V より高いと 1。入力に電流は流れない。', '足し算の 1 の位(1 + 1 = 10 の 0)と同じ。'],
    demo: gateDemo('xor', 'A と B が違う間だけ、出力が 5 V'),
  },
  acSource: {
    lead: '時間とともに電圧が変わる電源(信号源)。',
    points: ['波の形・大きさ・速さは、部品の横の文字に書いてある。'],
  },
  ammeter: {
    lead: '通る電流を測る部品(電流計)。',
    points: ['測りたい道に一列に入れる。'],
  },
  speaker: {
    lead: '電流で振動板(コーン)を動かして音を出す部品(スピーカー)。',
    points: [
      '中身は 8 Ω の抵抗。電流の向きが変わるたびにコーン(振動板)が前後に動いて音を出す。',
      '1 秒に揺れる回数(Hz)が多いほど高い音。',
      '大きな電流が要る。オペアンプの出力に直接つなぐと、オペアンプが焼ける。',
    ],
    demo: {
      // 1 V・2 Hz の正弦波をつないだときの電流
      netlist: {
        nodeCount: 2,
        elements: [
          { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 1, hz: 2 },
          { kind: 'resistor', id: 'R', a: 1, b: 0, ohms: SPEAKER_OHMS },
        ],
      },
      durationS: 1,
      probe: { kind: 'current', elementId: 'R' },
      caption: '1 V・2 Hz の信号をつないだときの電流(向きが変わるたびにコーンが動く)',
    },
  },
  transformer: {
    lead: '2 つのコイルを鉄心で結んだもの(トランス)。巻き数の比で交流の電圧を変える。',
    points: [
      '巻数比 10:1 なら、二次(右)の電圧は一次(左)のおよそ 1/10。',
      '直流は通らない(一次に電池をつなぐと、二次はすぐ 0 V になる)。',
      '一次と二次は電気的につながっていない。点(●)のある端どうしが同じ向きに動く。',
    ],
    demo: {
      // 一次 = ±10 V・50 Hz、10:1 の二次に 1 kΩ
      netlist: {
        nodeCount: 3,
        elements: [
          { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 10, hz: 50 },
          { kind: 'transformer', id: 'T', p1: 1, p2: 0, s1: 2, s2: 0, ratio: 10 },
          { kind: 'resistor', id: 'R', a: 2, b: 0, ohms: 1000 },
        ],
      },
      durationS: 0.1,
      dt: 1e-4,
      probe: { kind: 'voltage', node: 2 },
      ref: { kind: 'voltage', node: 1 },
      caption: '一次の ±10 V(薄い線)が、10:1 の二次では約 ±1 V',
    },
  },
  multiplier: {
    lead: '2 つの電圧を掛けて 10 で割った電圧を出す IC(アナログ乗算器。OUT = X × Y ÷ 10 V)。',
    points: [
      '片方にゆっくり変わる電圧(エンベロープ)をつなぐと、もう片方の音の大きさを動かす音量つまみ(VCA)になる。',
      '両方に音(信号源)をつなぐと、2 つの周波数の和と差が出て、鐘のような音(リングモジュレーター)になる。',
      '出力は ±9 V まで、出力抵抗は 1 Ω。入力に電流は流れず、電源は中に入っている。',
      '計算は 1 ステップ前の入力で決まる。出力を入力へ戻す使い方は暴れることがある。',
    ],
    demo: {
      // X = ±9 V・20 Hz の三角波、Y = 0〜10 V・1 Hz の三角波(上がって下がる)。OUT は X の山が Y に合わせて大きくなる
      netlist: {
        nodeCount: 4,
        elements: [
          { kind: 'acSource', id: 'X', pos: 1, neg: 0, amplitude: 9, hz: 20, wave: 'triangle' },
          { kind: 'acSource', id: 'Y', pos: 2, neg: 0, amplitude: 5, offset: 5, hz: 1, wave: 'triangle' },
          { kind: 'multiplier', id: 'M', x: 1, y: 2, out: 3 },
          { kind: 'resistor', id: 'R', a: 3, b: 0, ohms: 1000 },
        ],
      },
      durationS: 1,
      dt: 1e-4,
      probe: { kind: 'voltage', node: 3 },
      ref: { kind: 'voltage', node: 2 },
      caption: '三角波 X(±9 V・20 Hz)に、上がって下がる Y(薄い線)を掛けた出力。Y が大きいほど出力が大きい',
    },
  },
  delay: DELAY_CARD,
  keyboard: KEYBOARD_CARD,
  pen: PEN_CARD,
  tracer: {
    lead: '素子の I-V 特性を描く。− は GND。',
    points: [
      '+ に素子をつなぎ、素子のもう一方を GND につなぐ。グラフが、横 = 素子の電圧・縦 = 流れる電流になる。',
      '設定で「測るもの」(2 端子・トランジスタ)と「直列の抵抗」を選ぶ。トランジスタは B にベースをつなぐと、ベースの電流を 5 段に変えて線を 5 本重ねる。',
    ],
  },
};

/** デモの波形(等間隔 n 点)。数値は手で書かず、その場で解く。 */
export function demoSeries(demo: DemoSpec, n = 120, probe: Probe = demo.probe): Float64Array {
  const result = simulate(demo.netlist, { duration: demo.durationS, dt: demo.dt });
  return sampleUniform(result.times, readProbe(result, probe), n);
}

/**
 * 面に入ったときの支給(`granted`)のうち、この面が初登場の種類(支給の順)。
 * 2 種類以上ある面(id 149 の AND・OR・NOT)は、カードを閉じるたびに次を開く。
 */
export function debutCardTypes(granted: Record<ItemKey, number>, stageId: number): PartType[] {
  const types = new Set<PartType>();
  for (const [key, n] of Object.entries(granted)) {
    if (n <= 0) continue;
    const type = parseItemKey(key)?.type;
    if (type && (PART_DEBUT_STAGE as Partial<Record<PartType, number>>)[type] === stageId) types.add(type);
  }
  return [...types];
}

export interface NextPreview {
  id: number;
  /** 表示の番号(「面 N」の N)。 */
  no: number;
  title: string;
  /** 次の面が初登場の素子(複数なら最初の 1 つ)。 */
  newPart: PartType | null;
}

/** 結果シートの「次は: 面 N『題名』」。次の面は並びで 1 つ後(`nextStageId`。play の onNext と同じ)。最後の面は null。 */
export function nextPreview(stageId: number): NextPreview | null {
  const nextId = nextStageId(stageId);
  if (nextId === null) return null;
  const next = getStage(nextId);
  const debuts = (Object.entries(PART_DEBUT_STAGE) as [PartType, number][]).filter(([, id]) => id === next.id);
  return { id: next.id, no: displayNo(next.id), title: next.title, newPart: debuts[0]?.[0] ?? null };
}
