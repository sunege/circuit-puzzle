// 机の紙吹雪(T302)。トロフィーのまわりの小さなものと、連鎖の最後の画面全体のもの。どちらも pointer-events なしで、終わったら消す。
import { h } from '../dom';
import { CHAIN_FINALE_MS } from '../deskChain';

const COLORS = ['#e5483a', '#3fc45a', '#f2d230', '#2f7bf0', '#f5a3c4'];
const SMALL_MS = 900;

const piece = (i: number, vars: Record<string, string>): HTMLSpanElement => {
  const style = Object.entries({ '--c': COLORS[i % COLORS.length] ?? '#f2d230', ...vars })
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');
  return h('span', { class: 'confetti-piece', style });
};

/** 箱を into に足して、ms で消す。返すのは先に消す関数。 */
function burst(into: HTMLElement, cls: string, pieces: HTMLElement[], ms: number): () => void {
  const box = h('span', { class: cls, 'aria-hidden': 'true' }, ...pieces);
  into.append(box);
  const timer = window.setTimeout(() => box.remove(), ms);
  return () => {
    window.clearTimeout(timer);
    box.remove();
  };
}

export function smallConfetti(into: HTMLElement): () => void {
  const pieces = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI + Math.random() * 0.4;
    const r = 18 + Math.random() * 16;
    return piece(i, { '--dx': `${Math.round(r * Math.cos(a))}px`, '--dy': `${Math.round(r * Math.sin(a) - 8)}px` });
  });
  return burst(into, 'confetti small', pieces, SMALL_MS);
}

export function screenConfetti(): () => void {
  const pieces = Array.from({ length: 90 }, (_, i) =>
    piece(i, {
      '--x': `${Math.round(Math.random() * 100)}%`,
      '--sway': `${Math.round(Math.random() * 80 - 40)}px`,
      '--delay': `${Math.round(Math.random() * 400)}ms`,
      '--spin': `${Math.round(360 + Math.random() * 720)}deg`,
    }),
  );
  return burst(document.body, 'confetti screen-wide', pieces, CHAIN_FINALE_MS);
}
