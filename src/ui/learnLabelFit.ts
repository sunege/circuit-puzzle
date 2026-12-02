// 単元の図: 文字を大きくしたせいで起きる重なりを直す(T157)。
// 値の文字と鍵の置き場所は遊ぶ画面の文字の大きさ(13 px)で決まっているので、図で文字が広がると、
// 2 行の文字の行どうしや、隣の部品の鍵にかかることがある。
import { LINE_H, LOCK_H, LOCK_W, labelSize } from './board/labels';

/** 値の文字(`text.label`)が font の大きさで描かれたときの箱。 */
function labelBox(t: SVGTextElement, font: number): { x0: number; y0: number; x1: number; y1: number } {
  const x = Number(t.getAttribute('x'));
  const y = Number(t.getAttribute('y'));
  const w = (labelSize(t.textContent ?? '').w * font) / 13;
  const a = t.getAttribute('text-anchor');
  const x0 = a === 'end' ? x - w : a === 'middle' ? x - w / 2 : x;
  return { x0, y0: y - font / 2, x1: x0 + w, y1: y + font / 2 };
}

/** 値の文字にかかる鍵の印を取り除く(部品が固定なことは、図の文章と「固定」の見た目では変わらない)。 */
export function dropCoveredLocks(svg: SVGSVGElement, font: number): void {
  const boxes = Array.from(svg.querySelectorAll<SVGTextElement>('text.label')).map((t) => labelBox(t, font));
  for (const lock of Array.from(svg.querySelectorAll<SVGGElement>('g.lock'))) {
    const m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/.exec(lock.getAttribute('transform') ?? '');
    if (!m) continue;
    const x = Number(m[1]);
    const y = Number(m[2]);
    const hit = boxes.some((b) => x - LOCK_W / 2 < b.x1 && b.x0 < x + LOCK_W / 2 && y - LOCK_H / 2 < b.y1 && b.y0 < y + LOCK_H / 2);
    if (hit) lock.remove();
  }
}

/** 2 行の値の文字(交流電源の「交流」と「±5 V・10 Hz」など)の行の間を、文字の大きさに合わせて広げる。何度呼んでもよい。 */
export function spreadLabelLines(svg: SVGSVGElement, font: number): void {
  const texts = Array.from(svg.querySelectorAll<SVGTextElement>('text.label'));
  for (const t of texts) if (!t.hasAttribute('data-y0')) t.setAttribute('data-y0', t.getAttribute('y') ?? '0');
  const y0 = (t: SVGTextElement): number => Number(t.getAttribute('data-y0'));
  const used = new Set<SVGTextElement>();
  for (const a of texts) {
    if (used.has(a)) continue;
    // 同じ x で、もとの行間(LINE_H)だけ離れて並ぶ文字を、ひとまとまりの複数行とみなす
    const group = [a];
    for (let next = texts.find((b) => !used.has(b) && !group.includes(b) && b.getAttribute('x') === a.getAttribute('x') && Math.abs(y0(b) - y0(group[group.length - 1]!) - LINE_H) < 0.5); next; ) {
      group.push(next);
      const last = next;
      next = texts.find((b) => !used.has(b) && !group.includes(b) && b.getAttribute('x') === a.getAttribute('x') && Math.abs(y0(b) - y0(last) - LINE_H) < 0.5);
    }
    group.forEach((t) => used.add(t));
    if (group.length < 2) continue;
    const gap = Math.max(LINE_H, (LINE_H * font) / 13);
    const mid = (y0(group[0]!) + y0(group[group.length - 1]!)) / 2;
    group.forEach((t, i) => t.setAttribute('y', String(mid + (i - (group.length - 1) / 2) * gap)));
  }
}

/** 値の文字(`text.label`)が font の大きさで描かれたときの箱の一覧。図の表示の範囲を、文字がはみ出さないよう広げるのに使う(T160)。 */
export function labelRects(svg: SVGSVGElement, font: number): { x0: number; y0: number; x1: number; y1: number }[] {
  return Array.from(svg.querySelectorAll<SVGTextElement>('text.label')).map((t) => labelBox(t, font));
}
