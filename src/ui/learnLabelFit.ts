// 単元の図: 文字を大きくしたせいで起きる重なりを直す(T157)。
// 値の文字と鍵の置き場所は遊ぶ画面の文字の大きさ(13 px)で決まっているので、図で文字が広がると、
// 2 行の文字の行どうしや、隣の部品の鍵にかかることがある。
import { LINE_H, LOCK_H, LOCK_W, labelSize } from './board/labels';

/** 値の文字(`text.label`)が font の大きさで描かれたときの箱。 */
function labelBox(t: SVGTextElement, fontBase: number): { x0: number; y0: number; x1: number; y1: number } {
  // shrinkToFit で小さくした文字は、その大きさで測る
  const shrunk = /^([\d.]+)px$/.exec(t.style.fontSize);
  const font = shrunk ? Number(shrunk[1]) : fontBase;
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

type Box = { x0: number; y0: number; x1: number; y1: number };

/** 拡大した印(`g.marker.out`。点を中心に k 倍)の箱。 */
function scaledMarkerBoxes(svg: SVGSVGElement, k: number): Box[] {
  const boxes: Box[] = [];
  for (const g of Array.from(svg.querySelectorAll('g.marker.out'))) {
    const ring = g.querySelector('.marker-ring');
    const tag = g.querySelector('.marker-tag');
    const cx = Number(ring?.getAttribute('cx'));
    const cy = Number(ring?.getAttribute('cy'));
    const tx = Number(tag?.getAttribute('x'));
    const ty = Number(tag?.getAttribute('y'));
    const tw = Number(tag?.getAttribute('width'));
    const th = Number(tag?.getAttribute('height'));
    if (![cx, cy, tx, ty, tw, th].every(Number.isFinite)) continue;
    const r = { x0: Math.min(cx - 7, tx), y0: Math.min(cy - 7, ty), x1: Math.max(cx + 7, tx + tw), y1: Math.max(cy + 7, ty + th) };
    boxes.push({ x0: cx + (r.x0 - cx) * k, y0: cy + (r.y0 - cy) * k, x1: cx + (r.x1 - cx) * k, y1: cy + (r.y1 - cy) * k });
  }
  return boxes;
}

/**
 * 拡大した印(OUT・コイルなどのタグ)にかかった値の文字を、上か下に(少ない方へ)ずらして避ける(T162)。
 * 文字の置き場所は遊ぶ画面の大きさで決まっているので、図で印を拡大すると重なることがある。
 */
export function dodgeMarkers(svg: SVGSVGElement, font: number, k: number): void {
  const marks = scaledMarkerBoxes(svg, k);
  if (marks.length === 0) return;
  for (const t of Array.from(svg.querySelectorAll<SVGTextElement>('text.label'))) {
    const b = labelBox(t, font);
    const hit = marks.find((m) => b.x0 < m.x1 && m.x0 < b.x1 && b.y0 < m.y1 && m.y0 < b.y1);
    if (!hit) continue;
    const up = b.y1 - hit.y0 + 2;
    const down = hit.y1 - b.y0 + 2;
    t.setAttribute('y', String(Number(t.getAttribute('y')) + (up <= down ? -up : down)));
  }
}

/** 線分(ワールド座標)。部品の記号の長方形も、同じ形(x0..x1・y0..y1)で表す。 */
export type Seg = { x0: number; y0: number; x1: number; y1: number };

/** 値の文字が避けるもの: 配線と、部品の記号の長方形(中心つき)。 */
export interface Obstacles {
  wires: readonly Seg[];
  bodies: readonly { rect: Seg; x: number; y: number }[];
}

/** 文字の位置 (x, y) にいちばん近い中心の部品(=その文字の持ち主)を除いた、避けるものの一覧。 */
function obstaclesFor(o: Obstacles, x: number, y: number): Seg[] {
  const own = [...o.bodies].sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
  return [...o.wires, ...o.bodies.filter((b) => b !== own).map((b) => b.rect)];
}

const hitsSeg = (b: Box, s: Seg): boolean => Math.max(s.x0, s.x1) > b.x0 && Math.min(s.x0, s.x1) < b.x1 && Math.max(s.y0, s.y1) > b.y0 && Math.min(s.y0, s.y1) < b.y1;

/**
 * 値の文字が配線にかかるとき、部品の反対側(部品の中心について左右反転した位置)へ移す(T162)。
 * 同じ x・向きの複数行は、まとめて移す。反転しても配線にかかるなら動かさない。
 * 文字から最も近い部品を、その文字の持ち主とみなす(持ち主の記号の長方形は避けなくてよい)。
 */
export function dodgeWires(svg: SVGSVGElement, font: number, obs: Obstacles): void {
  const texts = Array.from(svg.querySelectorAll<SVGTextElement>('text.label'));
  const done = new Set<SVGTextElement>();
  for (const a of texts) {
    if (done.has(a)) continue;
    const anchor = a.getAttribute('text-anchor') ?? 'start';
    if (anchor === 'middle') continue;
    const x = a.getAttribute('x');
    const group = texts.filter((b) => b.getAttribute('x') === x && (b.getAttribute('text-anchor') ?? 'start') === anchor && Math.abs(Number(b.getAttribute('y')) - Number(a.getAttribute('y'))) < font * 3);
    group.forEach((g) => done.add(g));
    const boxes = group.map((g) => labelBox(g, font));
    const mid = { x: Number(x), y: Number(a.getAttribute('y')) };
    const wires = obstaclesFor(obs, mid.x, mid.y);
    if (!boxes.some((b) => wires.some((w) => hitsSeg(b, w)))) continue;
    const c = [...obs.bodies].sort((p, q) => Math.hypot(p.x - mid.x, p.y - mid.y) - Math.hypot(q.x - mid.x, q.y - mid.y))[0];
    if (!c) continue;
    const nx = 2 * c.x - Number(x);
    const flipped = boxes.map((b) => (anchor === 'start' ? { ...b, x0: nx - (b.x1 - b.x0), x1: nx } : { ...b, x0: nx, x1: nx + (b.x1 - b.x0) }));
    if (flipped.some((b) => wires.some((w) => hitsSeg(b, w)))) {
      const scale = fitScale(boxes, wires, anchor);
      // 大きく縮めないと収まらないなら、文字を縮めずに「方形波 / 0〜5 V・1 Hz」を「0〜5 V / 1 Hz」の 2 行にして細くする
      if (scale < SHRINK_OK && compactLabel(group)) continue;
      shrinkToFit(group, boxes, wires, anchor, font);
      continue;
    }
    group.forEach((g) => {
      g.setAttribute('x', String(nx));
      g.setAttribute('text-anchor', anchor === 'start' ? 'end' : 'start');
    });
  }
}

const overlaps = (a: Box, b: Box): boolean => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1;
const union = (bs: readonly Box[]): Box => ({
  x0: Math.min(...bs.map((b) => b.x0)),
  y0: Math.min(...bs.map((b) => b.y0)),
  x1: Math.max(...bs.map((b) => b.x1)),
  y1: Math.max(...bs.map((b) => b.y1)),
});

/**
 * 値の文字どうしが重なったとき、片方(同じ x の複数行はひとまとまり)を上か下にずらして離す(T162)。
 * ずらした先が別の文字や配線にかかるなら動かさない。
 */
export function separateLabels(svg: SVGSVGElement, font: number, obs: Obstacles): void {
  const texts = Array.from(svg.querySelectorAll<SVGTextElement>('text.label'));
  const units: SVGTextElement[][] = [];
  for (const a of texts) {
    const u = units.find((g) => g[0]!.getAttribute('x') === a.getAttribute('x') && g[0]!.getAttribute('text-anchor') === a.getAttribute('text-anchor') && Math.abs(Number(g[g.length - 1]!.getAttribute('y')) - Number(a.getAttribute('y'))) < font * 1.6);
    if (u) u.push(a);
    else units.push([a]);
  }
  const boxOf = (u: readonly SVGTextElement[], dy = 0): Box => {
    const b = union(u.map((t) => labelBox(t, font)));
    return { ...b, y0: b.y0 + dy, y1: b.y1 + dy };
  };
  const free = (i: number, dy: number): boolean => {
    const b = boxOf(units[i]!, dy);
    const wires = obstaclesFor(obs, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    return !wires.some((w) => hitsSeg(b, w)) && units.every((u, k) => k === i || !overlaps(b, boxOf(u)));
  };
  const move = (i: number, dy: number): void => units[i]!.forEach((t) => t.setAttribute('y', String(Number(t.getAttribute('y')) + dy)));
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const a = boxOf(units[i]!);
        const b = boxOf(units[j]!);
        if (!overlaps(a, b)) continue;
        const down = a.y1 - b.y0 + 2; // j を下へ
        const up = -(b.y1 - a.y0 + 2); // j を上へ
        const tries: [number, number][] = [[j, down], [j, up], [i, -down], [i, -up]];
        const pick = tries.sort((p, q) => Math.abs(p[1]) - Math.abs(q[1])).find(([k, dy]) => free(k, dy));
        if (pick) {
          move(pick[0], pick[1]);
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

/** 文字を小さくしてよい下限(font に対する倍率)。 */
const MIN_SHRINK = 0.8;

/** 反転できないとき: 文字の向かう先の障害物の手前までに収まるよう、文字を少し(0.8 倍まで)小さくする。 */
function fitScale(boxes: readonly Box[], obs: readonly Seg[], anchor: string): number {
  let scale = 1;
  for (const b of boxes) {
    const w = b.x1 - b.x0;
    for (const o of obs) {
      if (!hitsSeg(b, o)) continue;
      const gap = anchor === 'start' ? Math.min(o.x0, o.x1) - b.x0 - 1 : b.x1 - Math.max(o.x0, o.x1) - 1;
      scale = Math.min(scale, gap / w);
    }
  }
  return scale;
}

/** この倍率以上の縮めかたで収まるなら、縮めるだけにする。 */
const SHRINK_OK = MIN_SHRINK;

/**
 * 「名前 / 値・値」の 2 行の文字(「方形波 / 0〜5 V・1 Hz」)を、名前をやめて「値 / 値」の 2 行にして細くする(T173)。
 * 2 行目に「・」がない文字は変えない(変えたら true)。
 */
function compactLabel(group: readonly SVGTextElement[]): boolean {
  if (group.length !== 2) return false;
  const parts = (group[1]!.textContent ?? '').split('・');
  if (parts.length < 2) return false;
  group[0]!.textContent = parts[0]!;
  group[1]!.textContent = parts.slice(1).join('・');
  return true;
}

function shrinkToFit(group: readonly SVGTextElement[], boxes: readonly Box[], obs: readonly Seg[], anchor: string, font: number): void {
  const scale = fitScale(boxes, obs, anchor);
  if (scale < MIN_SHRINK || scale >= 1) return;
  group.forEach((g) => g.style.setProperty('font-size', `${(font * scale).toFixed(1)}px`));
}

/** 接地記号の「GND」の文字(`text.gnd-rail-text`。font の大きさの太字、x が中心・y が基線)の箱。 */
export function railTextBox(x: number, y: number, font: number): Box {
  return { x0: x - font * 1.0, y0: y - font * 0.85, x1: x + font * 1.0, y1: y + font * 0.2 };
}

/**
 * 値の文字が「GND」の文字にかかるとき、上へずらして離す(T173)。
 * レールの左端の近くにある電源の値の文字は、図で大きくなると左へ伸びて GND の文字にかかる。
 * 同じ x・向きの複数行はひとまとまり。ずらす向きは上だけ(下はレールの記号)。
 */
export function dodgeRailText(svg: SVGSVGElement, font: number): void {
  const rails = Array.from(svg.querySelectorAll<SVGTextElement>('text.gnd-rail-text')).map((t) => railTextBox(Number(t.getAttribute('x')), Number(t.getAttribute('y')), font));
  if (rails.length === 0) return;
  const texts = Array.from(svg.querySelectorAll<SVGTextElement>('text.label'));
  const done = new Set<SVGTextElement>();
  for (const a of texts) {
    if (done.has(a)) continue;
    const group = texts.filter((b) => b.getAttribute('x') === a.getAttribute('x') && b.getAttribute('text-anchor') === a.getAttribute('text-anchor') && Math.abs(Number(b.getAttribute('y')) - Number(a.getAttribute('y'))) < font * 3);
    group.forEach((g) => done.add(g));
    const b = union(group.map((g) => labelBox(g, font)));
    const hit = rails.find((r) => overlaps(b, r));
    if (!hit) continue;
    const dy = b.y1 - hit.y0 + 2;
    group.forEach((g) => g.setAttribute('y', String(Number(g.getAttribute('y')) - dy)));
  }
}
