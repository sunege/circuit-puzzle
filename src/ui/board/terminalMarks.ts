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
    const text = s('text', { x, y, class: `label terminal-mark${m.pin ? ' pin' : ''}`, 'text-anchor': 'middle' }, m.text);
    return m.bar ? [text, s('line', { x1: x - 5, y1: y - 8.5, x2: x + 5, y2: y - 8.5, class: 'terminal-bar' })] : [text];
  });
}
