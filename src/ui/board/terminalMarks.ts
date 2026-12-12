import type { PartType, Rot } from '../../board/model';
import { s } from './svg';

/** 記号の中の端子の印(文字)。局所座標の中心 (x, y)。文字は回さず、部品を回しても読める向きで描く(T283) */
export const TERMINAL_MARKS: Partial<Record<PartType, readonly { x: number; y: number; text: string }[]>> = {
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

/** 部品の原点 (ox, oy)・向き rot に置いた印を、ワールド座標の文字として返す。 */
export function terminalMarkTexts(type: PartType, ox: number, oy: number, rot: Rot): SVGElement[] {
  const marks = TERMINAL_MARKS[type];
  if (!marks) return [];
  const rad = (rot * Math.PI) / 180;
  const c = Math.round(Math.cos(rad));
  const sn = Math.round(Math.sin(rad));
  return marks.map((m) => {
    const x = ox + m.x * c - m.y * sn;
    const y = oy + m.x * sn + m.y * c;
    return s('text', { x, y, class: 'label terminal-mark', 'text-anchor': 'middle' }, m.text);
  });
}
