import type { PartType, Rot } from '../../board/model';
import { s } from './svg';

interface TerminalMark {
  x: number;
  y: number;
  text: string;
  /** 大きめの文字(ラッチの端子の名前。T382) */
  pin?: boolean;
  /** 文字の上に線を引く(S̄・R̄・Q̄。字形に頼らず線で描く。T382) */
  bar?: boolean;
}

const pin = (x: number, y: number, text: string, bar = false): TerminalMark => ({ x, y, text, pin: true, bar });
const LATCH_OUT_MARKS = [pin(82, -40, 'Q'), pin(82, 40, 'Q', true)];

/** 記号の中の端子の印(文字)。局所座標の中心 (x, y)。文字は回さず、部品を回しても読める向きで描く(T283) */
export const TERMINAL_MARKS: Partial<Record<PartType, readonly TerminalMark[]>> = {
  srLatch: [pin(38, -40, 'S', true), pin(38, 40, 'R', true), ...LATCH_OUT_MARKS],
  dLatch: [pin(38, -40, 'D'), pin(38, 40, 'G'), ...LATCH_OUT_MARKS],
  dFlipFlop: [pin(38, -40, 'D'), pin(49, 40, 'CK'), ...LATCH_OUT_MARKS],
  keyboard: [
    { x: 79, y: -35, text: '音' },
    { x: 79, y: 35, text: 'ゲート' },
  ],
  tracer: [
    { x: 10, y: -8, text: '−' },
    { x: 86, y: -35, text: '+' },
    { x: 86, y: 35, text: 'B' },
  ],
  pen: [
    { x: 10, y: -8, text: '−' },
    { x: 86, y: -35, text: 'X' },
    { x: 86, y: 35, text: 'Y' },
  ],
};

/** 部品の原点 (ox, oy)・向き rot に置いた印を、ワールド座標の文字(と上線)として返す。 */
export function terminalMarkTexts(type: PartType, ox: number, oy: number, rot: Rot): SVGElement[] {
  const marks = TERMINAL_MARKS[type];
  if (!marks) return [];
  const rad = (rot * Math.PI) / 180;
  const c = Math.round(Math.cos(rad));
  const sn = Math.round(Math.sin(rad));
  return marks.flatMap((m) => {
    const x = ox + m.x * c - m.y * sn;
    const y = oy + m.x * sn + m.y * c;
    if (!m.pin) return [s('text', { x, y, class: 'label terminal-mark', 'text-anchor': 'middle' }, m.text)];
    // 「値の文字」(text.label)にはしない(図で文字を大きくするとき、上線と別々に動かされないように)
    const text = s('text', { x, y, class: 'terminal-pin-text', 'text-anchor': 'middle' }, m.text);
    const bar = m.bar ? [s('line', { x1: x - 5, y1: y - PIN_BAR_UP, x2: x + 5, y2: y - PIN_BAR_UP, class: 'terminal-bar' })] : [];
    return [s('g', { class: 'terminal-pin', 'data-x': x, 'data-y': y, 'data-cy': oy + LATCH_CENTER_X * sn }, text, ...bar)];
  });
}

/** 端子の名前の文字(board.css の .terminal-pin-text)の大きさ(px)と、文字の中心から上線まで。 */
const PIN_TEXT_PX = 14;
const PIN_BAR_UP = 8.5;
/** ラッチの箱の中心(局所座標 (60, 0))と、箱の上下の端までの長さ。 */
const LATCH_CENTER_X = 60;
const LATCH_HALF_H = 56;
/** 箱の端と上線の間に残すすきま。 */
const PIN_EDGE_GAP = 3;
/** 拡大の上限。これより大きいと、文字が箱の横の線にかかる。 */
const PIN_SCALE_MAX = 2;

/**
 * 図の中でラッチの端子の名前を font の大きさにする倍率と、箱の中心へ寄せる量(T384)。
 * 上線は文字と一緒に大きくなるので、箱の端の線にかかる分だけ寄せる。元より小さくはしない。
 */
export function pinScale(font: number): { k: number; inward: number } {
  const k = Math.min(PIN_SCALE_MAX, Math.max(1, font / PIN_TEXT_PX));
  return { k, inward: Math.max(0, 40 + PIN_BAR_UP * k - (LATCH_HALF_H - PIN_EDGE_GAP)) };
}

/** 図(単元・解説)の中の端子の名前を拡大する。何度呼んでもよい。遊ぶ盤では呼ばない。 */
export function scalePins(svg: SVGSVGElement, font: number): void {
  const { k, inward } = pinScale(font);
  for (const g of Array.from(svg.querySelectorAll<SVGGElement>('g.terminal-pin'))) {
    const x = Number(g.dataset.x);
    const y = Number(g.dataset.y);
    const dy = Math.sign(Number(g.dataset.cy) - y) * inward;
    g.setAttribute('transform', `translate(${x} ${y + dy}) scale(${k.toFixed(3)}) translate(${-x} ${-y})`);
  }
}
