// 数値カードの答え合わせ(T141)。
import type { LessonCard } from './types';

const FULL_DIGITS = '０１２３４５６７８９';

/** 全角を半角に直し、カンマと空白を消して数にする。空や数でなければ null。 */
export function parseNumberInput(text: string): number | null {
  let s = '';
  for (const ch of text) {
    const d = FULL_DIGITS.indexOf(ch);
    if (d >= 0) s += String(d);
    else if (ch === '．') s += '.';
    else if (ch === '－' || ch === '−') s += '-';
    else if (ch === ',' || ch === '，' || /\s/.test(ch)) continue;
    else s += ch;
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** |value − answer| ≤ (tolerance ?? 0.02) × |answer|。答えが 0 なら |value| ≤ 1e-9。 */
export function isNumberCorrect(card: Pick<Extract<LessonCard, { kind: 'number' }>, 'answer' | 'tolerance'>, value: number): boolean {
  if (!Number.isFinite(value)) return false;
  if (card.answer === 0) return Math.abs(value) <= 1e-9;
  return Math.abs(value - card.answer) <= (card.tolerance ?? 0.02) * Math.abs(card.answer);
}
