// 「学ぶ」の画面の純粋な小さい関数(T142)。
import type { LessonDef } from '../../learn/types';

/** 「3 / 7」。まとめの画面(card が cards.length)では「7 / 7」。 */
export function counterText(card: number, total: number): string {
  return `${Math.min(card + 1, total)} / ${total}`;
}

/** 進み具合の棒の割合(0〜1)。済んだカードの数 / カードの数。 */
export function progressRatio(done: readonly number[], total: number): number {
  if (total <= 0) return 0;
  return Math.min(1, new Set(done).size / total);
}

/** 「次へ」を押せるか。今のカードが済んでいること。 */
export function canAdvance(done: readonly number[], card: number): boolean {
  return done.includes(card);
}

/** 数値カードの「答え: 900 Ω」。 */
export function answerText(answer: number, unit: string): string {
  return unit ? `答え: ${answer} ${unit}` : `答え: ${answer}`;
}

/** 一覧の「N / M 修了」。 */
export function chapterCountText(learned: number, lessons: readonly LessonDef[]): string {
  return `${learned} / ${lessons.length} 修了`;
}
