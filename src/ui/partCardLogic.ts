// 論理ゲート(T116・T121)とラッチの集積回路(T382)の部品カード。
import type { GatePartType } from '../board/gates';
import { latchElements } from '../board/latches';
import type { LatchPartType } from '../board/latches';
import type { ElementSpec, GateOp, Netlist } from '../sim/types';
import { displayNo } from '../stages/worlds';
import type { DemoSpec, PartCard } from './partCards';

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

/** ラッチのカードの共通の一文 */
const LATCH_OUT = '覚えた値を Q に出し続ける。Q̄ はいつも Q の逆。使うのは片方だけでもよい。';
const latchInside = (id: number): string => `中はステージ ${displayNo(id)} で組む回路と同じ働き。電源は中に入っている。`;

/** 盤と同じ展開(`latchElements`)で作るラッチのデモ。nodes = 端子の名前 → 節点(1〜count)。q を測り、ref の端子を薄い線で描く */
function latchDemo(type: LatchPartType, nodes: Record<string, number>, count: number, inputs: ElementSpec[], durationS: number, ref: string, caption: string): DemoSpec {
  let next = count + 1;
  const elements = [...inputs, ...latchElements(type, 'L', (name) => nodes[name] as number, () => next++)];
  return {
    netlist: { nodeCount: next, elements },
    durationS,
    probe: { kind: 'voltage', node: nodes.q as number },
    ref: { kind: 'voltage', node: nodes[ref] as number },
    caption,
  };
}
const clock = (id: string, pos: number, hz: number): ElementSpec => ({ kind: 'acSource', id, pos, neg: 0, amplitude: 2.5, offset: 2.5, hz, wave: 'square' });
/** ふだん 5 V で、t から 0.3 秒だけ 0 V になる入力(5 V の節点 vdd から 1 kΩ と、GND へのスイッチ) */
const lowPulse = (id: string, node: number, vdd: number, t: number): ElementSpec[] => [
  { kind: 'resistor', id: `${id}r`, a: vdd, b: node, ohms: 1000 },
  { kind: 'switch', id: `${id}s`, a: node, b: 0, events: [{ t, closed: true }, { t: t + 0.3, closed: false }] },
];

export const LOGIC_CARDS: Record<GatePartType | LatchPartType, PartCard> = {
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
  srLatch: {
    lead: 'S̄ を 0 にすると 1、R̄ を 0 にすると 0 を覚える部品(SR ラッチ)。',
    points: ['S̄ も R̄ も 1 の間は、覚えたまま変わらない。', LATCH_OUT, latchInside(69)],
    demo: latchDemo(
      'srLatch',
      { sb: 1, rb: 2, q: 3, qb: 4 },
      5,
      [{ kind: 'battery', id: 'V', pos: 5, neg: 0, volts: 5 }, ...lowPulse('S', 1, 5, 0.5), ...lowPulse('R', 2, 5, 2)],
      3,
      'sb',
      'S̄(薄い線)が一瞬 0 V になると、Q は 5 V になって、そのまま覚える。2 秒で R̄ が 0 V になると、Q は 0 V に戻る',
    ),
  },
  dLatch: {
    lead: 'G が 1 の間は D を通し、0 の間は覚える部品(D ラッチ)。',
    points: ['G が 0 になった瞬間の D を覚え、そのあと D が変わっても Q は変わらない。', LATCH_OUT, latchInside(132)],
    demo: latchDemo(
      'dLatch',
      { d: 1, g: 2, q: 3, qb: 4 },
      4,
      [clock('D', 1, 1.25), clock('G', 2, 0.5)],
      1.95, // 2 秒で G が 1 に戻る手前まで
      'd',
      'G が 1 の間(1 秒まで)は D(薄い線)と同じ。G が 0 になると、その瞬間の 5 V を覚える',
    ),
  },
  dFlipFlop: {
    lead: 'CK が 1 から 0 に変わる瞬間の D を覚える部品(D フリップフロップ)。',
    points: [
      'ほかの時に D が変わっても Q は変わらない。CK の ▷ は「変わる瞬間に働く」、○ は「1 から 0 で働く」の印。',
      LATCH_OUT,
      'Q̄ を D に戻すと、CK 2 回で Q が 1 回くり返す。数珠つなぎにすると、2 進数で数えるカウンタになる。',
      latchInside(133),
    ],
    demo: latchDemo(
      'dFlipFlop',
      { ck: 1, d: 3, q: 2, qb: 3 },
      3,
      [clock('C', 1, 1)],
      3.95,
      'ck',
      'Q̄ を D に戻したとき。CK(薄い線)が 1 から 0 に変わるたびに、Q が入れかわる',
    ),
  },
};
