import { CATALOG } from './catalog';
import { rotateOffset } from './shape';
import { partTerminalCurrents } from './wireFlow';
import type { SegmentFlow } from './wireFlow';
import type { PartType, PlacedPart } from './model';
import type { SimResult } from '../sim/types';

// 部品の記号の「端子の線」(端子の点 → 本体の入口)の形(T158)。座標は rot 0 の局所 px(symbols.ts と同じ。1 マス = 40 px)。

type Lead = [number, number][];

const line = (x0: number, y0: number, x1: number, y1: number): Lead => [
  [x0, y0],
  [x1, y1],
];
/** a: 左の端子から x まで、b: 右の端子(80)から x まで */
const hor = (a: number, b: number, an = 'a', bn = 'b'): Record<string, Lead> =>
  ({ [an]: line(0, 0, a, 0), [bn]: line(80, 0, b, 0) });
const nmosLeads = (top: string, bottom: string): Record<string, Lead> => ({
  gate: line(0, 0, 30, 0),
  [top]: [[80, -40], [64, -40], [64, -14], [40, -14]],
  [bottom]: [[80, 40], [64, 40], [64, 14], [40, 14]],
});
const gate2 = (a: number, y: number): Record<string, Lead> => ({
  a: line(0, -40, a, -40),
  b: line(0, 40, a, 40),
  y: line(120, 0, y, 0),
});
/** ラッチの出力 2 本(T382) */
const latchOut = { q: line(120, -40, 96, -40), qb: line(120, 40, 96, 40) };

export const PART_LEADS: Record<PartType, Record<string, Lead>> = {
  battery: hor(34, 46, 'pos', 'neg'),
  resistor: hor(16, 64),
  inductor: hor(16, 64),
  capacitor: hor(35, 45),
  varcap: hor(35, 45),
  pot: { ...hor(16, 64), w: line(40, -40, 40, -20) },
  switch: hor(20, 60),
  spdt: { common: line(0, 0, 18, 0), a: line(80, -40, 60, -40), b: line(80, 40, 60, 40) },
  diode: hor(28, 52, 'anode', 'cathode'),
  led: hor(28, 52, 'anode', 'cathode'),
  zener: hor(28, 52, 'anode', 'cathode'),
  npn: { base: line(0, 0, 36, 0), collector: line(80, -40, 36, -7), emitter: line(80, 40, 36, 7) },
  pnp: { base: line(0, 0, 36, 0), emitter: line(80, -40, 36, -7), collector: line(80, 40, 36, 7) },
  nmos: nmosLeads('drain', 'source'),
  pmos: nmosLeads('source', 'drain'),
  opamp: { minus: line(0, -40, 20, -40), plus: line(0, 40, 20, 40), out: line(120, 0, 106, 0) },
  gateAnd: gate2(24, 106),
  gateNand: gate2(24, 116),
  gateOr: gate2(25, 108),
  gateXor: gate2(25, 108),
  gateNor: gate2(25, 110),
  gateNot: { a: line(0, 0, 24, 0), y: line(120, 0, 106, 0) },
  srLatch: { sb: line(0, -40, 24, -40), rb: line(0, 40, 24, 40), ...latchOut },
  dLatch: { d: line(0, -40, 24, -40), g: line(0, 40, 24, 40), ...latchOut },
  dFlipFlop: { d: line(0, -40, 24, -40), ck: line(0, 40, 14, 40), ...latchOut }, // CK は ○ の手前まで
  multiplier: { x: line(0, -40, 20, -40), y: line(0, 40, 20, 40), out: line(120, 0, 106, 0) },
  keyboard: { com: line(0, 0, 20, 0), out: line(120, -40, 100, -40), gate: line(120, 40, 100, 40) },
  tracer: { com: line(0, 0, 20, 0), plus: line(120, -40, 100, -40), step: line(120, 40, 100, 40) },
  pen: { com: line(0, 0, 20, 0), x: line(120, -40, 100, -40), y: line(120, 40, 100, 40) },
  acSource: hor(22, 58, 'pos', 'neg'),
  ammeter: hor(22, 58),
  speaker: hor(22, 58),
  delay: { inp: line(0, 0, 24, 0), out: line(120, 0, 106, 0) },
  transformer: { p1: line(0, -40, 40, -40), p2: line(0, 40, 40, 40), s1: line(120, -40, 80, -40), s2: line(120, 40, 80, 40) },
};

const CELL_PX = 40;

/** 端子の名前 → 端子から本体へ向かう向き(マス単位。部品の向きを反映)。 */
export function partLeadDirections(part: Pick<PlacedPart, 'type' | 'rot'>): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = {};
  for (const [name, [a, b]] of Object.entries(PART_LEADS[part.type])) {
    const [x, y] = rotateOffset((b[0] - a[0]) / CELL_PX, (b[1] - a[1]) / CELL_PX, part.rot);
    out[name] = { x, y };
  }
  return out;
}

/**
 * 部品の端子の線の区間ごとの電流。座標はマス単位(部品の向き・位置を反映)。
 * `amps` は端子から本体へ向かう向きが正(= 配線から部品へ入る電流)。`wireId` は `lead:<部品 id>:<端子名>`。
 */
export function partLeadFlows(part: PlacedPart, sim: SimResult, n: number): SegmentFlow[] {
  const leads = PART_LEADS[part.type];
  const amps = partTerminalCurrents(part, sim, n);
  const names = Object.keys(leads);
  const out: SegmentFlow[] = [];
  // 端子の並び(terminalPositions と同じ)は電流の並びと同じ。名前から添字を引く
  const order = CATALOG[part.type].terminals.map((t) => t.name);
  for (const name of names) {
    const poly = leads[name];
    const a = amps[order.indexOf(name)] ?? 0;
    const pts = poly.map(([px, py]) => {
      const [dx, dy] = rotateOffset(px / CELL_PX, py / CELL_PX, part.rot);
      return { x: part.x + dx, y: part.y + dy };
    });
    for (let i = 0; i + 1 < pts.length; i++) {
      out.push({ wireId: `lead:${part.id}:${name}`, from: pts[i], to: pts[i + 1], amps: a });
    }
  }
  return out;
}
