// 進行と経済の定数(初期案。プレイテストで調整する)。
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';

/** 種類ごとの値段(値によらず同じ。T31)。 */
export const PRICES = {
  battery: 10,
  resistor: 5,
  switch: 20,
  spdt: 20,
  capacitor: 30,
  diode: 40,
  inductor: 40,
  pot: 30,
  varcap: 40,
  led: 15,
  zener: 40,
  npn: 50,
  pnp: 50,
  nmos: 50,
  pmos: 50,
  opamp: 60,
  gateAnd: 30, // T121
  gateOr: 30,
  gateNot: 20,
  gateNand: 30, // T116
  gateNor: 30,
  gateXor: 40,
  srLatch: 60, // T382
  dLatch: 80,
  dFlipFlop: 100,
  transformer: 60, // T189
  multiplier: 80, // T231
  delay: 80, // T247
} as const;
export const REWARD_FIRST_CLEAR = 20;
export const REWARD_PER_STAR = 5; // 新しく取った星 1 つごと(クリアの星も含む)
/** 初期の品物(最初から在庫にあり、手持ちに出ている): 電池 1.5 V・9 V、抵抗 1 kΩ・2 kΩ・10 kΩ・20 kΩ。数は初期のセーブを移すときの「無料でもらった数」にだけ使う。 */
export const INITIAL_INVENTORY: Readonly<Record<ItemKey, number>> = {
  'battery:1.5': 1,
  'battery:9': 1,
  'resistor:1000': 2,
  'resistor:2000': 1,
  'resistor:10000': 1,
  'resistor:20000': 1,
};
export const SELL_RATE = 1.0; // 品物(goods)を買った値段で売り戻す割合

/** 素子が初登場する面。この面をクリアすると、その種類のすべての値が在庫に入る(交流電源・電流計は入らない)。 */
export const PART_DEBUT_STAGE = {
  battery: 1,
  resistor: 2,
  switch: 5,
  capacitor: 6,
  spdt: 7,
  diode: 8,
  inductor: 16,
  pot: 11,
  varcap: 14,
  led: 21,
  zener: 22,
  npn: 23,
  pnp: 55, // 面 55(上側のスイッチ。T112)
  opamp: 26,
  nmos: 65, // 面 65(電圧で開け閉め。T115)
  pmos: 66,
  gateAnd: 149, // 面 id 149(AND・OR・NOT を部品として使い始める。T380)
  gateOr: 149,
  gateNot: 149,
  gateNand: 68, // 面 68(ゲートを組み合わせる。T117)
  gateXor: 70,
  srLatch: 132, // 面 id 132・133(前の面で組んだラッチを部品 1 つで使う。T382)
  dLatch: 133,
  transformer: 72, // 面 72(電圧を下げる。T190)
  multiplier: 100, // 面 100(ポーンと鳴らす。T233。99 の乗算器は固定部品)
  delay: 109, // 面 109(エコー。T249 で面ができるまでは実験室・全開放でだけ出る)
} as const;

/** 初登場ではないが、この面をクリアすると在庫に入り、実験室のトレイに出る素子(T121。次の面の予告・「新しい部品」には出さない)。 */
export const PART_UNLOCK_STAGE = { gateNor: 149, dFlipFlop: 133 } as const;

/** ショップの品物の種類(T185): 盤の色・配線の色・道具・作業机の飾り(T186)・キット(T286)。 */
export type GoodKind = 'board' | 'wire' | 'tool' | 'desk' | 'kit';
export interface GoodDef {
  id: string;
  kind: GoodKind;
  name: string;
  price: number;
  note: string;
  /** 飾りの一言(電子工作の豆知識。T186。ホームの作業机で押すと出す)。 */
  fact?: string;
}
/** シンセサイザーのキットの品物 id(T286)。持っていると実験室のトレイに鍵盤が出て、回路例の「シンセのキット」が開ける。 */
export const KIT_SYNTH_ID = 'kit-synth';
/** カーブトレーサーのキットの品物 id(T295)。持っていると実験室のトレイにトレーサーが出て、回路例の「カーブトレーサーのキット」が開ける。 */
export const KIT_TRACER_ID = 'kit-tracer';
/** お絵かきのキットの品物 id(T300)。持っていると実験室のトレイにお絵かきペンが出て、回路例の「お絵かきのキット」が開ける。 */
export const KIT_PEN_ID = 'kit-pen';
/** 部品のほかの品物(T185)。1 つずつ買え、買った値段で売り戻せる。全開放では全部持っている扱い。 */
export const GOODS: readonly GoodDef[] = [
  { id: 'board-green', kind: 'board', name: '基板の緑', price: 120, note: 'ボードを緑の基板の色にする' },
  { id: 'board-paper', kind: 'board', name: '方眼紙', price: 120, note: 'ボードを方眼紙の色にする' },
  { id: 'board-navy', kind: 'board', name: '夜の紺', price: 120, note: 'ボードを紺色にする' },
  { id: 'wire-red', kind: 'wire', name: '赤い配線', price: 60, note: '配線を赤にする' },
  { id: 'wire-orange', kind: 'wire', name: 'だいだいの配線', price: 60, note: '配線をだいだい色にする' },
  { id: 'wire-green', kind: 'wire', name: '緑の配線', price: 60, note: '配線を緑にする' },
  // キット(T286): 実験室の鍵盤と、回路例の完成品のシンセ
  { id: KIT_SYNTH_ID, kind: 'kit', name: 'シンセサイザーのキット', price: 1500, note: '実験室で鍵盤を弾き、組んだ回路の音をその場で鳴らす。完成品の回路 3 つつき' },
  { id: KIT_TRACER_ID, kind: 'kit', name: 'カーブトレーサーのキット', price: 1000, note: '部品の I-V 特性をグラフに描く' },
  { id: KIT_PEN_ID, kind: 'kit', name: 'お絵かきのキット', price: 1000, note: '描いた絵を XY 表示に出して、回路で形を変える' },
  { id: 'calc', kind: 'tool', name: '回路の電卓', price: 200, note: '分圧・合成抵抗・時定数・LC の周期・LED の抵抗を計算する' },
  // 作業机の飾り(T186)。値段の順(机に並ぶ順もこれ)
  { id: 'desk-mug', kind: 'desk', name: 'マグカップ', price: 30, note: '机に置くマグカップ', fact: 'コーヒーは机の奥へ。こぼすと回路がショートします。' },
  { id: 'desk-plant', kind: 'desk', name: '観葉植物', price: 60, note: '机に置く小さな鉢', fact: '緑を見ると目が休まります。水やりはボードから離れた所で。' },
  { id: 'desk-tester', kind: 'desk', name: 'テスター', price: 80, note: '電圧・電流・抵抗を測る道具', fact: '電流を測るときは、回路の途中に入れて(直列に)つなぎます。' },
  { id: 'desk-iron', kind: 'desk', name: 'はんだごて', price: 100, note: '部品をつなぐ道具', fact: '先は 300 ℃ 以上。はんだを溶かして、部品と導線をつなぎます。' },
  { id: 'desk-breadboard', kind: 'desk', name: 'ブレッドボード', price: 120, note: '差すだけで回路を組める板', fact: '縦に並んだ 5 つの穴は、中でつながっています。' },
  { id: 'desk-tube', kind: 'desk', name: '真空管', price: 150, note: 'ガラスの中の増幅の部品', fact: 'トランジスタより前の時代に、音や信号を大きくしていた部品です。' },
  { id: 'desk-scope', kind: 'desk', name: 'オシロスコープ', price: 250, note: '波形を見る計測器', fact: '電圧の変わり方を波形で見る計測器。このシミュレータのグラフもその仲間です。' },
  { id: 'desk-trophy', kind: 'desk', name: '金のトロフィー', price: 500, note: '机の主役', fact: '腕のいい回路の作り手のしるし。' },
];

export function priceOf(type: PartType): number | undefined {
  return (PRICES as Partial<Record<PartType, number>>)[type];
}

/** 在庫に入る面(初登場の面。なければ `PART_UNLOCK_STAGE`)。 */
export function debutStageOf(type: PartType): number | undefined {
  return (PART_DEBUT_STAGE as Partial<Record<PartType, number>>)[type] ?? (PART_UNLOCK_STAGE as Partial<Record<PartType, number>>)[type];
}
