import { terminalPositions } from '../../board/model';
import type { BoardState, Marker, PlacedPart } from '../../board/model';
import { adjustedText } from '../../board/adjustable';
import { formatSource, formatValue } from '../format';
import { CELL, boardBounds, isForkShaped, isTriangleShaped, partBox, rotatePx } from './geometry';

export interface LabelPlacement {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  text: string; // 複数行は \n で区切る。(x, y) は全行の縦の中央
}

export interface Annotation {
  label?: LabelPlacement;
  lock?: { x: number; y: number };
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 他のものとの重なり判定に使う障害物。owner が自分の部品なら無視する。 */
type Obstacle =
  | { owner: string; kind: 'point'; x: number; y: number }
  | { owner: string; kind: 'seg'; x0: number; y0: number; x1: number; y1: number }
  | { owner: string; kind: 'rect'; r: Rect; weight?: number };

/** 盤の枠からはみ出す候補の減点(障害物 1 つ = 10 より十分重い) */
const OUT_OF_BOUNDS = 100;
/** ほかの部品の記号(partBox)に重なる減点。配線(10)より重い */
const PART_BOX_WEIGHT = 30;

const CHAR_W = 7.6; // 13px の太字 1 文字ぶんの目安(半角)
const WIDE_CHAR_W = 13; // 全角(かな・漢字・全角記号)
const LABEL_H = 16;
/** 複数行の文字の行の間隔(px) */
export const LINE_H = 15;
export const LOCK_W = 12;
export const LOCK_H = 15;
const PAD = 3;

/** 盤の枠(boardBounds)を、文字の置き場の判定に使う長方形にしたもの。 */
export function boardRect(cols: number, rows: number): Rect {
  const b = boardBounds(cols, rows);
  return { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
}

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

/** 部品の文字(値。信号源は種類と大きさ、可変抵抗・可変コンデンサは今の効き方)。なければ空文字。 */
export function partLabelText(part: PlacedPart): string {
  if (part.type === 'acSource' && part.params) return formatSource(part.params);
  return adjustedText(part) ?? formatValue(part.type, part.value);
}

/** 文字の大きさの目安(複数行は \n で区切る)。 */
export function labelSize(text: string): { w: number; h: number } {
  const lines = text.split('\n');
  const width = (line: string): number =>
    [...line].reduce((sum, ch) => sum + ((ch.codePointAt(0) ?? 0) >= 0x2e80 ? WIDE_CHAR_W : CHAR_W), 0);
  return { w: Math.max(...lines.map(width)), h: LABEL_H + (lines.length - 1) * LINE_H };
}

/** GND レールの左端の外側に描く接地記号の位置(ワールド座標。記号の縦線の x とレールの y)。 */
export function railSymbolAt(rail: readonly Marker[]): { x: number; y: number } | null {
  if (rail.length === 0) return null;
  const left = Math.min(...rail.map((m) => m.x));
  return { x: px(left) - RAIL_SYMBOL_DX, y: px(rail[0].y) };
}
/** 接地記号を、レールの左端の格子点からどれだけ左に置くか(px)。 */
export const RAIL_SYMBOL_DX = 16;

export const MARKER_ICON_W = 12; // OUT のタグの、点から遠い側の端に置く印(つまみ ⠿ か鍵。T88)の幅(px)
/**
 * OUT などのタグ(`.marker-tag`)の長方形(ワールド座標)。ふつうは点の右上。幅は文字と印(`MARKER_ICON_W`)のぶん。
 * 右に出すと盤の枠(レールの右端の格子点 + 0.6 マス)の外にはみ出すときは左上に出す。
 */
export function markerTagRect(m: Marker, markers: readonly Marker[]): Rect {
  const x = px(m.x);
  const y = px(m.y);
  const w = 8 + m.label.length * 8 + MARKER_ICON_W;
  const railRight = Math.max(-Infinity, ...markers.filter((q) => q.rail).map((q) => q.x));
  const edge = Number.isFinite(railRight) ? px(railRight) + CELL * 0.6 : Infinity;
  const x0 = x + 10 + w > edge ? x - 10 - w : x + 10;
  return { x0, y0: y - 21, x1: x0 + w, y1: y - 4 };
}

function obstaclesOf(board: BoardState, markers: Marker[], withBoxes = false): Obstacle[] {
  const out: Obstacle[] = [];
  for (const w of board.wires) {
    out.push({ owner: w.id, kind: 'seg', x0: px(w.from.x), y0: px(w.from.y), x1: px(w.to.x), y1: px(w.to.y) });
  }
  for (const p of board.parts) {
    if (withBoxes) {
      const b = partBox(p);
      out.push({ owner: p.id, kind: 'rect', r: { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }, weight: PART_BOX_WEIGHT });
    }
    const t = terminalPositions(p);
    for (const q of t) out.push({ owner: p.id, kind: 'point', x: px(q.x), y: px(q.y) });
    if (isTriangleShaped(p.type)) {
      // オペアンプは 3 端子を結ぶ三角形の範囲に記号がある
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]].filter(([, j]) => t[j])) {
        out.push({ owner: p.id, kind: 'seg', x0: px(t[i].x), y0: px(t[i].y), x1: px(t[j].x), y1: px(t[j].y) });
      }
    } else if (isForkShaped(p.type)) {
      // 切替スイッチ・トランジスタは、基準点から残りの 2 端子へ向かう範囲に記号がある
      for (const q of t.slice(1)) {
        out.push({ owner: p.id, kind: 'seg', x0: px(t[0].x), y0: px(t[0].y), x1: px(q.x), y1: px(q.y) });
      }
    } else {
      out.push({ owner: p.id, kind: 'seg', x0: px(t[0].x), y0: px(t[0].y), x1: px(t[1].x), y1: px(t[1].y) });
      if (t[2]) {
        // 可変抵抗の中点 w は、本体の中央から w へ向かう線
        const mx = (px(t[0].x) + px(t[1].x)) / 2;
        const my = (px(t[0].y) + px(t[1].y)) / 2;
        out.push({ owner: p.id, kind: 'seg', x0: mx, y0: my, x1: px(t[2].x), y1: px(t[2].y) });
      }
    }
  }
  const rail = markers.filter((m) => m.rail);
  for (const m of markers) {
    const x = px(m.x);
    const y = px(m.y);
    if (m.rail) out.push({ owner: m.label, kind: 'point', x, y });
    else if (m.label === 'GND') out.push({ owner: m.label, kind: 'rect', r: { x0: x - 11, y0: y, x1: x + 11, y1: y + 20 } });
    else {
      const tag = markerTagRect(m, markers);
      out.push({ owner: m.label, kind: 'rect', r: { x0: Math.min(x - 7, tag.x0), y0: tag.y0, x1: Math.max(x + 7, tag.x1), y1: y + 7 } });
    }
  }
  const sym = railSymbolAt(rail);
  if (sym) out.push({ owner: 'GND', kind: 'rect', r: { x0: sym.x - 14, y0: sym.y - 18, x1: sym.x + 11, y1: sym.y + 20 } });
  return out;
}

/**
 * 候補を順に試して、減点が最も少ない最初のものを選ぶ(同点なら前の候補)。
 * 障害物との重なりは 1 つ 10(部品の記号の枠は 30)、盤の枠(bounds)からのはみ出しは 100。
 */
function pick<T>(cands: T[], rectOf: (c: T) => Rect, obstacles: Obstacle[], owner: string, bounds?: Rect): { cand: T; rect: Rect; score: number } {
  let best: { cand: T; rect: Rect; score: number } | null = null;
  cands.forEach((cand, i) => {
    const rect = rectOf(cand);
    let score = i * 0.01;
    for (const o of obstacles) if (o.owner !== owner && hits(rect, o)) score += o.kind === 'rect' ? (o.weight ?? 10) : 10;
    if (bounds && (rect.x0 < bounds.x0 || rect.y0 < bounds.y0 || rect.x1 > bounds.x1 || rect.y1 > bounds.y1)) score += OUT_OF_BOUNDS;
    if (!best || score < best.score) best = { cand, rect, score };
  });
  if (!best) throw new Error('候補がありません');
  return best;
}

/** 文字の長方形。off は記号の中央からのずらし(横にずらすときは x の向きだけ使い、記号から gap 離す)。 */
function labelRect(mid: { x: number; y: number }, off: [number, number], size: { w: number; h: number }, gap: number): Rect {
  const [dx, dy] = off;
  const { w, h } = size;
  if (Math.abs(dx) > Math.abs(dy)) {
    const x0 = dx > 0 ? mid.x + gap : mid.x - gap - w;
    return { x0, y0: mid.y - h / 2, x1: x0 + w, y1: mid.y + h / 2 };
  }
  return { x0: mid.x - w / 2, y0: mid.y + dy - h / 2, x1: mid.x + w / 2, y1: mid.y + dy + h / 2 };
}

/** 文字の長方形から置き場所(anchor つき)を作る。(x, y) は全行の縦の中央。 */
function placementOf(rect: Rect, anchor: LabelPlacement['anchor'], text: string): LabelPlacement {
  const x = anchor === 'start' ? rect.x0 : anchor === 'end' ? rect.x1 : (rect.x0 + rect.x1) / 2;
  return { x, y: (rect.y0 + rect.y1) / 2, anchor, text };
}

/** 信号源の文字は、種類と大きさの間(1 行目の最初の空白)で改行した 2 行(3 行)版を作る。分けられなければ null。 */
function splitText(part: PlacedPart, text: string): string | null {
  if (part.type !== 'acSource') return null;
  const i = text.indexOf(' ');
  return i < 0 ? null : `${text.slice(0, i)}\n${text.slice(i + 1)}`;
}

interface LabelCand {
  rect: Rect;
  placement: LabelPlacement;
  sign: number; // 鍵の印の側を決めるための符号(局所 y。-1 が「上」)
}

/**
 * 値の文字と固定部品の鍵の印を置く位置を決める。候補は順に
 * 1. 記号の両側(上と下、縦向きなら右と左)
 * 2. 2 行に分けた両側(信号源だけ)
 * 3. 記号の軸の向きの外側(端子の先)
 * 4. 記号の両側を少しずつ遠ざけた位置(ほかが全部ふさがっているときの逃げ場)
 * で、ほかの配線・端子・部品の記号・マーカー・先に置いた文字と重ならず、盤の枠(bounds)の内側に
 * 入るものを選ぶ(同点なら前の候補)。部品の記号との重なりは配線との重なりより重く数える。
 * 部品 id → 位置。値も鍵もない部品は含まない。
 */
export function layoutAnnotations(board: BoardState, markers: Marker[], bounds?: Rect): Map<string, Annotation> {
  const obstacles = obstaclesOf(board, markers, true);
  const result = new Map<string, Annotation>();

  for (const part of board.parts) {
    const text = partLabelText(part);
    if (!text && !part.fixed) continue;
    const round = part.type === 'acSource' || part.type === 'ammeter'; // 丸い記号(半径 18)は文字を少し離す
    const ann: Annotation = {};
    const ox = px(part.x);
    const oy = px(part.y);
    const [mx, my] = rotatePx(40, 0, part.rot); // 記号の中央(局所 (40, 0))
    const mid = { x: ox + mx, y: oy + my };
    let labelSign = -1; // 局所 y の符号。-1 が「上」

    if (text) {
      const gap = round ? 24 : 20;
      const texts = [text];
      const split = splitText(part, text);
      if (split) texts.push(split);
      const cands: LabelCand[] = [];
      // 1・2. 記号の両側(1 行の版、続いて分けた版)
      for (const t of texts) {
        const size = labelSize(t);
        const dist = (round ? 28 : part.type === 'varcap' ? 27 : 22) + (size.h - LABEL_H) / 2; // 可変コンデンサは斜めの矢印を避ける
        // 可変抵抗は中点 w(局所 y = −40)の側に文字を置かない
        const sides = part.type === 'pot' ? [dist] : [-dist, dist];
        for (const ly of sides) {
          const off = rotatePx(0, ly, part.rot);
          const rect = labelRect(mid, off, size, gap);
          const [dx, dy] = off;
          const side = Math.abs(dx) > Math.abs(dy);
          const placement: LabelPlacement = side
            ? { x: mid.x + Math.sign(dx) * gap, y: mid.y, anchor: dx > 0 ? 'start' : 'end', text: t }
            : { x: mid.x, y: mid.y + dy, anchor: 'middle', text: t };
          cands.push({ rect, placement, sign: Math.sign(ly) });
        }
      }
      // 3. 軸の向きの外側(端子の先)。いちばん小さくなる版の文字を使う
      const last = texts[texts.length - 1];
      const size = labelSize(last);
      for (const lx of [0, 80]) {
        const [ex, ey] = rotatePx(lx, 0, part.rot);
        const [ax, ay] = rotatePx(lx === 0 ? -1 : 1, 0, part.rot);
        const e = { x: ox + ex, y: oy + ey };
        if (Math.abs(ax) > Math.abs(ay)) {
          const x0 = ax > 0 ? e.x + 14 : e.x - 14 - size.w;
          const rect = { x0, y0: e.y - size.h / 2, x1: x0 + size.w, y1: e.y + size.h / 2 };
          cands.push({ rect, placement: placementOf(rect, ax > 0 ? 'start' : 'end', last), sign: -1 });
        } else {
          const y0 = ay > 0 ? e.y + 14 : e.y - 14 - size.h;
          const rect = { x0: e.x - size.w / 2, y0, x1: e.x + size.w / 2, y1: y0 + size.h };
          cands.push({ rect, placement: placementOf(rect, 'middle', last), sign: -1 });
        }
      }
      // 4. どこもふさがっているときの逃げ場: 記号の両側を少しずつ遠ざけた位置(部品や配線の列を越える)
      const far = labelSize(texts[texts.length - 1]);
      for (let k = 1; k <= 6; k++) {
        for (const sg of part.type === 'pot' ? [1] : [-1, 1]) {
          const ly = sg * ((round ? 28 : 22) + (far.h - LABEL_H) / 2 + k * 20);
          const off = rotatePx(0, ly, part.rot);
          const rect = labelRect(mid, off, far, gap);
          const [dx, dy] = off;
          const placement: LabelPlacement =
            Math.abs(dx) > Math.abs(dy)
              ? { x: mid.x + Math.sign(dx) * gap, y: mid.y, anchor: dx > 0 ? 'start' : 'end', text: texts[texts.length - 1] }
              : { x: mid.x, y: mid.y + dy, anchor: 'middle', text: texts[texts.length - 1] };
          cands.push({ rect, placement, sign: sg });
        }
      }
      const { cand, rect } = pick(cands, (c) => c.rect, obstacles, part.id, bounds);
      ann.label = cand.placement;
      labelSign = cand.sign;
      // 自分の鍵の印からは避けられるように、持ち主を分ける(部品の本体・端子は自分の部品として無視されたまま)
      obstacles.push({ owner: `${part.id}:label`, kind: 'rect', r: rect });
    }

    if (part.fixed) {
      const lockCands: [number, number][] =
        isForkShaped(part.type)
          ? [-labelSign, labelSign].map((sg) => [8, 14 * sg] as [number, number])
          : isTriangleShaped(part.type)
            ? [-labelSign, labelSign].map((sg) => [84, 28 * sg] as [number, number]) // 三角形の斜辺の外側
            : [
                ...[-labelSign, labelSign].map((sg) => [40, (round ? 30 : 25) * sg] as [number, number]),
                // 両側がふさがる(盤の端で片側が枠の外、もう片側に値の文字)ときは、文字のさらに外側に置く(T78)
                ...Array.from({ length: 14 }, (_, k) => [40, labelSign * ((round ? 30 : 25) + 6 * (k + 1))] as [number, number]),
              ];
      const rectOf = ([lx, ly]: [number, number]): Rect => {
        const [rx, ry] = rotatePx(lx, ly, part.rot);
        return { x0: ox + rx - LOCK_W / 2, y0: oy + ry - LOCK_H / 2, x1: ox + rx + LOCK_W / 2, y1: oy + ry + LOCK_H / 2 };
      };
      const { cand, rect } = pick(lockCands, rectOf, obstacles, part.id, bounds);
      const [rx, ry] = rotatePx(cand[0], cand[1], part.rot);
      ann.lock = { x: ox + rx, y: oy + ry };
      obstacles.push({ owner: part.id, kind: 'rect', r: rect });
    }
    result.set(part.id, ann);
  }
  return result;
}

export const CALLOUT_H = 22;
const CALLOUT_CHAR_W = 8;
const CALLOUT_PAD_X = 10;

/** 吹き出しの幅(文字数から)。 */
export const calloutWidth = (text: string): number => text.length * CALLOUT_CHAR_W + CALLOUT_PAD_X * 2;

/**
 * テスターのピン (px, py)(ワールド座標)の吹き出しの位置。右・左・上・下の候補から、
 * 配線・端子・部品・マーカー・すでに置いた吹き出し(taken)に最も重ならない側を選ぶ。
 * visible(今の表示範囲。ワールド座標)があれば、はみ出さない側を優先する。
 * height は吹き出しの高さ(ミニ波形を描く吹き出しは文字だけのものより高い)。
 */
export function placeCallout(
  board: BoardState,
  markers: Marker[],
  pin: { x: number; y: number },
  width: number,
  taken: Rect[] = [],
  visible?: Rect,
  height = CALLOUT_H,
  bounds?: Rect,
): Rect {
  return placeCalloutScored(board, markers, pin, width, taken, visible, height, bounds).rect;
}

/** placeCallout と同じ。何にも重ならない位置があったか(free)も返す(電流の札は、なければ出さない。T86)。 */
export function placeCalloutScored(
  board: BoardState,
  markers: Marker[],
  pin: { x: number; y: number },
  width: number,
  taken: Rect[] = [],
  visible?: Rect,
  height = CALLOUT_H,
  bounds?: Rect,
): { rect: Rect; free: boolean } {
  const obstacles = obstaclesOf(board, markers);
  // 値の文字も避ける(文字の置き場は layoutAnnotations と同じ)
  for (const ann of layoutAnnotations(board, markers, bounds).values()) {
    const k = ann.lock; // 固定部品の鍵の印も避ける
    if (k) obstacles.push({ owner: '', kind: 'rect', r: { x0: k.x - LOCK_W / 2, y0: k.y - LOCK_H / 2, x1: k.x + LOCK_W / 2, y1: k.y + LOCK_H / 2 } });
    const l = ann.label;
    if (!l) continue;
    const { w, h } = labelSize(l.text);
    const x0 = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
    obstacles.push({ owner: '', kind: 'rect', r: { x0, y0: l.y - h / 2, x1: x0 + w, y1: l.y + h / 2 } });
  }
  for (const r of taken) obstacles.push({ owner: '', kind: 'rect', r });
  if (visible) {
    // 表示の外にはみ出す候補は避ける(外側に帯状の障害物を置く)
    const { x0, y0, x1, y1 } = visible;
    const far = 1e4;
    for (const r of [
      { x0: x0 - far, y0: y0 - far, x1: x0, y1: y1 + far },
      { x0: x1, y0: y0 - far, x1: x1 + far, y1: y1 + far },
      { x0: x0 - far, y0: y0 - far, x1: x1 + far, y1: y0 },
      { x0: x0 - far, y0: y1, x1: x1 + far, y1: y1 + far },
    ]) {
      obstacles.push({ owner: '', kind: 'rect', r });
    }
  }
  const h = height;
  const box = (x0: number, y0: number): Rect => ({ x0, y0, x1: x0 + width, y1: y0 + h });
  // 右・左・上・下、続いて斜め(上と下の候補が配線や記号に重なる狭い所の逃げ場)の順に試す
  const cands: Rect[] = [
    box(pin.x + 14, pin.y - h / 2),
    box(pin.x - 14 - width, pin.y - h / 2),
    box(pin.x - width / 2, pin.y - 16 - h),
    box(pin.x - width / 2, pin.y + 16),
    box(pin.x + 14, pin.y + 10),
    box(pin.x - 14 - width, pin.y + 10),
    box(pin.x + 14, pin.y - 10 - h),
    box(pin.x - 14 - width, pin.y - 10 - h),
    // 値の文字やマーカーのタグが近くにあるときは、その外側(ピンから離れるので引き出し線でつなぐ)
    box(pin.x + 64, pin.y - h / 2),
    box(pin.x - 64 - width, pin.y - h / 2),
    box(pin.x - width / 2, pin.y - 52 - h),
    box(pin.x - width / 2, pin.y + 52),
  ];
  const best = pick(cands, (c) => c, obstacles, '\0pin'); // どの障害物の owner とも一致しない名前
  return { rect: best.rect, free: best.score < 1 };
}
