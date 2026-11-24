import { terminalPositions } from '../../board/model';
import type { BoardState, Marker } from '../../board/model';
import { formatValue } from '../format';
import { CELL, rotatePx } from './geometry';

export interface LabelPlacement {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  text: string;
}

export interface Annotation {
  label?: LabelPlacement;
  lock?: { x: number; y: number };
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 他のものとの重なり判定に使う障害物。owner が自分の部品なら無視する。 */
type Obstacle =
  | { owner: string; kind: 'point'; x: number; y: number }
  | { owner: string; kind: 'seg'; x0: number; y0: number; x1: number; y1: number }
  | { owner: string; kind: 'rect'; r: Rect };

const CHAR_W = 7.6; // 13px の太字 1 文字ぶんの目安
const LABEL_H = 16;
const LOCK_W = 12;
const LOCK_H = 15;
const PAD = 3;

const px = (n: number): number => n * CELL;

const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x0 - PAD && x <= r.x1 + PAD && y >= r.y0 - PAD && y <= r.y1 + PAD;

const overlap = (a: Rect, b: Rect): boolean =>
  a.x0 - PAD < b.x1 && a.x1 + PAD > b.x0 && a.y0 - PAD < b.y1 && a.y1 + PAD > b.y0;

function hits(r: Rect, o: Obstacle): boolean {
  if (o.kind === 'point') return inside(r, o.x, o.y);
  if (o.kind === 'rect') return overlap(r, o.r);
  const len = Math.hypot(o.x1 - o.x0, o.y1 - o.y0);
  const n = Math.max(1, Math.ceil(len / 4));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (inside(r, o.x0 + (o.x1 - o.x0) * t, o.y0 + (o.y1 - o.y0) * t)) return true;
  }
  return false;
}

function obstaclesOf(board: BoardState, markers: Marker[]): Obstacle[] {
  const out: Obstacle[] = [];
  for (const w of board.wires) {
    out.push({ owner: w.id, kind: 'seg', x0: px(w.from.x), y0: px(w.from.y), x1: px(w.to.x), y1: px(w.to.y) });
  }
  for (const p of board.parts) {
    const t = terminalPositions(p);
    for (const q of t) out.push({ owner: p.id, kind: 'point', x: px(q.x), y: px(q.y) });
    if (p.type === 'spdt') {
      // 切替スイッチは common から a・b へ向かう範囲に記号がある
      for (const q of t.slice(1)) {
        out.push({ owner: p.id, kind: 'seg', x0: px(t[0].x), y0: px(t[0].y), x1: px(q.x), y1: px(q.y) });
      }
    } else {
      out.push({ owner: p.id, kind: 'seg', x0: px(t[0].x), y0: px(t[0].y), x1: px(t[1].x), y1: px(t[1].y) });
    }
  }
  for (const m of markers) {
    const x = px(m.x);
    const y = px(m.y);
    if (m.label === 'GND') out.push({ owner: m.label, kind: 'rect', r: { x0: x - 11, y0: y, x1: x + 11, y1: y + 20 } });
    else {
      const w = 8 + m.label.length * 8;
      out.push({ owner: m.label, kind: 'rect', r: { x0: x - 7, y0: y - 21, x1: x + 10 + w, y1: y + 7 } });
    }
  }
  return out;
}

/** 候補を順に試して、他と重ならない(重なりが最も少ない)最初のものを選ぶ。 */
function pick<T>(cands: T[], rectOf: (c: T) => Rect, obstacles: Obstacle[], owner: string): { cand: T; rect: Rect } {
  let best: { cand: T; rect: Rect; score: number } | null = null;
  cands.forEach((cand, i) => {
    const rect = rectOf(cand);
    let score = i * 0.5;
    for (const o of obstacles) if (o.owner !== owner && hits(rect, o)) score += 10;
    if (!best || score < best.score) best = { cand, rect, score };
  });
  if (!best) throw new Error('候補がありません');
  return best;
}

function labelRect(mid: { x: number; y: number }, off: [number, number], w: number): Rect {
  const [dx, dy] = off;
  if (Math.abs(dx) > Math.abs(dy)) {
    const x0 = dx > 0 ? mid.x + 20 : mid.x - 20 - w;
    return { x0, y0: mid.y - LABEL_H / 2, x1: x0 + w, y1: mid.y + LABEL_H / 2 };
  }
  return { x0: mid.x - w / 2, y0: mid.y + dy - LABEL_H / 2, x1: mid.x + w / 2, y1: mid.y + dy + LABEL_H / 2 };
}

/**
 * 値の文字と固定部品の鍵の印を置く位置を決める。記号の両側(上と下、縦向きなら右と左)の
 * 候補から、ほかの配線・端子・部品・マーカー・先に置いた文字と重ならない側を選ぶ。
 * 部品 id → 位置。値も鍵もない部品は含まない。
 */
export function layoutAnnotations(board: BoardState, markers: Marker[]): Map<string, Annotation> {
  const obstacles = obstaclesOf(board, markers);
  const result = new Map<string, Annotation>();

  for (const part of board.parts) {
    const text = formatValue(part.type, part.value);
    if (!text && !part.fixed) continue;
    const ann: Annotation = {};
    const ox = px(part.x);
    const oy = px(part.y);
    const [mx, my] = rotatePx(40, 0, part.rot); // 記号の中央(局所 (40, 0))
    const mid = { x: ox + mx, y: oy + my };
    let labelSign = -1; // 局所 y の符号。-1 が「上」

    if (text) {
      const w = text.length * CHAR_W;
      const cands = ([-22, 22] as const).map((ly) => ({ ly, off: rotatePx(0, ly, part.rot) }));
      const { cand, rect } = pick(cands, (c) => labelRect(mid, c.off, w), obstacles, part.id);
      const [dx, dy] = cand.off;
      const side = Math.abs(dx) > Math.abs(dy);
      ann.label = side
        ? { x: mid.x + Math.sign(dx) * 20, y: mid.y, anchor: dx > 0 ? 'start' : 'end', text }
        : { x: mid.x, y: mid.y + dy, anchor: 'middle', text };
      labelSign = Math.sign(cand.ly);
      obstacles.push({ owner: part.id, kind: 'rect', r: rect });
    }

    if (part.fixed) {
      const round = part.type === 'acSource' || part.type === 'ammeter';
      const lockCands: [number, number][] =
        part.type === 'spdt'
          ? [-labelSign, labelSign].map((sg) => [8, 14 * sg] as [number, number])
          : [-labelSign, labelSign].map((sg) => [40, (round ? 30 : 25) * sg] as [number, number]);
      const rectOf = ([lx, ly]: [number, number]): Rect => {
        const [rx, ry] = rotatePx(lx, ly, part.rot);
        return { x0: ox + rx - LOCK_W / 2, y0: oy + ry - LOCK_H / 2, x1: ox + rx + LOCK_W / 2, y1: oy + ry + LOCK_H / 2 };
      };
      const { cand, rect } = pick(lockCands, rectOf, obstacles, part.id);
      const [rx, ry] = rotatePx(cand[0], cand[1], part.rot);
      ann.lock = { x: ox + rx, y: oy + ry };
      obstacles.push({ owner: part.id, kind: 'rect', r: rect });
    }
    result.set(part.id, ann);
  }
  return result;
}
