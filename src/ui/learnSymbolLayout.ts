// 回路記号の図の配置(T181)。端子の名前の位置と、タイルの viewBox。純粋(DOM に触れない)。
import { CATALOG } from '../board/catalog';
import type { PartType } from '../board/model';
import type { SymbolItem } from '../learn/types';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface PinLabel {
  text: string;
  x: number; // 文字の位置(text-anchor に対する x)
  y: number; // 文字の基線
  anchor: 'start' | 'end' | 'middle';
  box: Box; // 文字の占める箱(重なりの検査用)
}
type Side = 'left' | 'right' | 'above';
/** [名前, 端子の名前(catalog), 置く側] */
type PinSpec = [string, string, Side];

/** 記号の端子の名前の出し方(部品の記号の局所座標。回転なし) */
export const PIN_SPECS: Partial<Record<PartType, PinSpec[]>> = {
  diode: [['アノード', 'anode', 'left'], ['カソード', 'cathode', 'right']],
  led: [['アノード', 'anode', 'left'], ['カソード', 'cathode', 'right']],
  zener: [['アノード', 'anode', 'left'], ['カソード', 'cathode', 'right']],
  npn: [['ベース', 'base', 'left'], ['コレクタ', 'collector', 'right'], ['エミッタ', 'emitter', 'right']],
  pnp: [['ベース', 'base', 'left'], ['コレクタ', 'collector', 'right'], ['エミッタ', 'emitter', 'right']],
  nmos: [['ゲート', 'gate', 'left'], ['ドレイン', 'drain', 'right'], ['ソース', 'source', 'right']],
  pmos: [['ゲート', 'gate', 'left'], ['ドレイン', 'drain', 'right'], ['ソース', 'source', 'right']],
  opamp: [['−入力', 'minus', 'left'], ['+入力', 'plus', 'left'], ['出力', 'out', 'right']],
  pot: [['a', 'a', 'left'], ['b', 'b', 'right'], ['w', 'w', 'above']],
  spdt: [['共通', 'common', 'left'], ['a', 'a', 'right'], ['b', 'b', 'right']],
};

const GAP = 7;

/** 文字列の幅の見積り(ASCII と − は 0.6 em、そのほかは 1 em) */
export function textWidth(text: string, font: number): number {
  let w = 0;
  for (const ch of text) w += /[\x20-\x7e−]/.test(ch) ? 0.6 * font : font;
  return w;
}

/** 端子の座標(1 マス = 40 px)。catalog にない名前は null */
function terminalAt(type: PartType, name: string): { x: number; y: number } | null {
  const t = CATALOG[type].terminals.find((q) => q.name === name);
  return t ? { x: t.dx * 40, y: t.dy * 40 } : null;
}

/** `type` の記号の端子の名前(文字の大きさ font は記号の局所座標の単位)。pins を使わない種類は空 */
export function pinLabels(type: PartType, font: number): PinLabel[] {
  const out: PinLabel[] = [];
  for (const [text, term, side] of PIN_SPECS[type] ?? []) {
    const p = terminalAt(type, term);
    if (!p) continue;
    const w = textWidth(text, font);
    const half = font * 0.6;
    if (side === 'above') {
      const base = p.y - GAP;
      out.push({ text, x: p.x, y: base, anchor: 'middle', box: { x0: p.x - w / 2, y0: base - font, x1: p.x + w / 2, y1: base + font * 0.2 } });
    } else if (side === 'left') {
      out.push({ text, x: p.x - GAP, y: p.y + font * 0.35, anchor: 'end', box: { x0: p.x - GAP - w, y0: p.y - half, x1: p.x - GAP, y1: p.y + half } });
    } else {
      out.push({ text, x: p.x + GAP, y: p.y + font * 0.35, anchor: 'start', box: { x0: p.x + GAP, y0: p.y - half, x1: p.x + GAP + w, y1: p.y + half } });
    }
  }
  return out;
}

const GATE_ALTS = new Set(['gate-and-box', 'gate-or-box', 'gate-not-box', 'gate-xor-box']);

/** 記号そのものの範囲(線の太さを含まない。端子の名前は含まない) */
export function symbolBox(item: SymbolItem): Box {
  if (item.ground) return { x0: -14, y0: -16, x1: 14, y1: 22 };
  if (item.alt === 'resistor-box') return { x0: 0, y0: -12, x1: 80, y1: 12 };
  if (item.alt && GATE_ALTS.has(item.alt)) return { x0: 0, y0: -46, x1: 120, y1: 46 };
  switch (item.part) {
    case 'multiplier':
      return { x0: 0, y0: -50, x1: 120, y1: 50 }; // T231
    case 'delay':
      return { x0: 0, y0: -40, x1: 120, y1: 40 }; // T247
    case 'keyboard':
    case 'tracer':
    case 'pen':
      return { x0: 0, y0: -50, x1: 120, y1: 50 }; // T283・T292。端子は (0,0)・(120,±40)
    case 'opamp':
      return { x0: 0, y0: -58, x1: 120, y1: 58 };
    case 'srLatch':
    case 'dLatch':
    case 'dFlipFlop':
      return { x0: 0, y0: -58, x1: 120, y1: 58 }; // T382。箱は ±56
    case 'transformer':
      return { x0: 0, y0: -42, x1: 120, y1: 42 }; // T189。端子は (0,±40)・(120,±40)
    case 'npn':
    case 'pnp':
    case 'nmos':
    case 'pmos':
    case 'spdt':
      return { x0: 0, y0: -42, x1: 80, y1: 42 };
    case 'pot':
      return { x0: 0, y0: -40, x1: 80, y1: 12 };
    case 'led':
      return { x0: 0, y0: -30, x1: 80, y1: 14 };
    case 'zener':
      return { x0: 0, y0: -20, x1: 80, y1: 20 };
    case 'switch':
      return { x0: 0, y0: -18, x1: 80, y1: 6 };
    case 'varcap':
      return { x0: 0, y0: -18, x1: 80, y1: 18 };
    case 'acSource':
    case 'ammeter':
    case 'speaker':
      return { x0: 0, y0: -20, x1: 80, y1: 20 };
    default:
      return { x0: 0, y0: -16, x1: 80, y1: 16 };
  }
}

const PAD = 4;

/** タイルの viewBox(記号 + 端子の名前を包む箱) */
export function tileBox(item: SymbolItem, font: number): Box {
  const b = { ...symbolBox(item) };
  if (item.pins && item.part) {
    for (const p of pinLabels(item.part, font)) {
      b.x0 = Math.min(b.x0, p.box.x0);
      b.y0 = Math.min(b.y0, p.box.y0);
      b.x1 = Math.max(b.x1, p.box.x1);
      b.y1 = Math.max(b.y1, p.box.y1);
    }
  }
  return { x0: b.x0 - PAD, y0: b.y0 - PAD, x1: b.x1 + PAD, y1: b.y1 + PAD };
}

/** 記号 1 単位が画面で何 CSS px になるか(個数が多いほど小さく。スマホ幅 325 px に 4 つが 2×2 で収まる) */
export function symbolScale(count: number): number {
  return count <= 2 ? 1.2 : count === 3 ? 1.0 : 0.9;
}

/** 文字をスマホ幅で 13 px に見せるための、記号の局所座標での大きさ */
export function symbolFont(count: number): number {
  return Math.ceil(13 / symbolScale(count));
}
