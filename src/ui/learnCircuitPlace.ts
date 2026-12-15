// 単元の回路の図に重ねる札・吹き出しの置き場所(T147)。純粋で、DOM には触れない。
import { terminalPositions } from '../board/model';
import type { BoardState, Marker, PlacedPart } from '../board/model';
import { isForkShaped, isTriangleShaped, partBox } from './board/geometry';
import type { Rect as BoxRect } from './board/geometry';
import { CELL } from './board/geometry';
import { labelSize, markerTagRect, placeCalloutScored, railSymbolAt, sharedAnnotations } from './board/labels';
import type { Rect } from './board/labels';
import { PHONE_BOX } from './learnFigFont';
import type { FigBox } from './learnFigFont';
import { markerDodgeY } from './learnLabelFit';

const NOTE_PAD_X = 8;
/** 置き場所を探す範囲を、回路の範囲からどれだけ広げるか(px。横は広め: 図はたいてい高さで縮むので、横は空いている)。 */
export const NOTE_MARGIN_X = 150;
export const NOTE_MARGIN_Y = 16;
/** 引き出し線が横切らない場所がないとき、置いてよい範囲を左右にこれだけ広げて探す(px)。 */
const WIDE_EXTRA_X = 150;
/** 札がピンからこれより離れたら引き出し線を引く(吹き出しはいつも引く)。 */
const LEADER_MIN = 8;

/** 吹き出し(問い)・数値の札・電流の札(矢印と値)。 */
export type NoteKind = 'callout' | 'reading' | 'current';

/** 電流の札の付け先の候補: 配線の区間の真ん中と、電流の向き(度。x 軸から時計回り)。 */
export interface NoteSpot {
  pin: { x: number; y: number };
  angle: number;
}

export interface FigureNote {
  kind: NoteKind;
  text: string;
  /** 付け先(ワールド座標) */
  pin: { x: number; y: number };
  /** 電流の札だけ: 付け先の候補(長い区間から。pin は最初の候補) */
  spots?: NoteSpot[];
  /** 印のタグを外に出したもの(tagOut): 印のタグと同じオレンジで描き、引き出し線が斜めになるよう、ピンの右上・右下に置く(引き出し線は鉛直から 24° 以上かたむく) */
  tag?: true;
}

export interface PlacedNote extends FigureNote {
  rect: Rect;
  /** ピンから札の縁までの引き出し線(引かないなら null) */
  leader: { x1: number; y1: number; x2: number; y2: number } | null;
  /** 電流の札の矢印の向き(度) */
  angle: number;
}


/** 札・吹き出しの高さ(ワールド座標の px)。 */
export const noteHeight = (font: number): number => font + 12;

/** 文字の幅の目安(`labelSize` は 13 px の太字なので、font に合わせて広げる)。 */
const textWidth = (text: string, font: number): number => Math.ceil((labelSize(text).w * font) / 13);

/** 電流の札の、矢印のぶんの幅(文字の大きさと同じ)。 */
export const arrowWidth = (font: number): number => font;

/** 札・吹き出しの幅。電流の札は枠なしで、矢印と文字のぶん。 */
export function noteWidth(text: string, font: number, kind: NoteKind = 'callout'): number {
  return kind === 'current' ? arrowWidth(font) + textWidth(text, font) + 4 : textWidth(text, font) + NOTE_PAD_X * 2;
}

/**
 * 値の文字(大きくした font の大きさ)の長方形。図の中では文字を大きくするので、置き場所の計算(13 px)とは別に避ける。
 * 拡大した印にかかる文字は、図と同じく(`dodgeMarkers`)上か下へずらした所(T180)。
 */
export function scaledLabelRects(board: BoardState, markers: Marker[], bounds: Rect, font: number): Rect[] {
  const marks = markers.filter((m) => !m.rail).map((m) => scaledMarkerRect(m, markers, font));
  const out: Rect[] = [];
  for (const ann of sharedAnnotations(board, markers, bounds).values()) {
    const l = ann.label;
    if (!l) continue;
    const base = labelSize(l.text);
    const w = (base.w * font) / 13;
    const h = (base.h * font) / 13;
    const x0 = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
    const r = { x0, y0: l.y - h / 2, x1: x0 + w, y1: l.y + h / 2 };
    const dy = markerDodgeY(r, marks);
    out.push({ ...r, y0: r.y0 + dy, y1: r.y1 + dy });
  }
  return out;
}

/** 付け先: 部品の id(部品の真ん中)・印の名前(印の点)・格子の点。見つからなければ null。 */
export function anchorPin(
  board: BoardState,
  markers: readonly Marker[],
  a: { part?: string; marker?: string; x?: number; y?: number },
): { x: number; y: number } | null {
  if (a.part !== undefined) {
    const part = board.parts.find((p) => p.id === a.part);
    if (!part) return null;
    const b = partBox(part);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }
  if (a.marker !== undefined) {
    const m = markers.find((k) => k.label === a.marker && !k.rail);
    return m ? { x: m.x * CELL, y: m.y * CELL } : null;
  }
  if (a.x !== undefined && a.y !== undefined) return { x: a.x * CELL, y: a.y * CELL };
  return null;
}

export const toEdges = (r: BoxRect): Rect => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h });

export const grow = (r: Rect, mx: number, my = mx): Rect => ({ x0: r.x0 - mx, y0: r.y0 - my, x1: r.x1 + mx, y1: r.y1 + my });

/** 2 端子の部品の記号の太さの半分(電流計の丸の半径 18 まで)。 */
const BODY_HALF = 18;

/** 部品の記号の長方形。2 端子は端子どうしの線に BODY_HALF の幅を付けたもの、ほかは選択の枠(`partBox`)。 */
export function bodyRect(part: PlacedPart): Rect {
  const t = terminalPositions(part);
  if (t.length !== 2 || isForkShaped(part.type) || isTriangleShaped(part.type)) return toEdges(partBox(part));
  const xs = t.map((q) => q.x * CELL);
  const ys = t.map((q) => q.y * CELL);
  return { x0: Math.min(...xs) - BODY_HALF, y0: Math.min(...ys) - BODY_HALF, x1: Math.max(...xs) + BODY_HALF, y1: Math.max(...ys) + BODY_HALF };
}

/** 印のタグの文字(board.css の .marker-text)の大きさ(px)。 */
const MARKER_TEXT_PX = 12;

/** 図の中で印(OUT など)を、点を中心に拡大する倍率(タグの文字を font の大きさにする)。 */
export const markerScale = (font: number): number => font / MARKER_TEXT_PX;

/** 拡大した印(点とタグ)の長方形。 */
export function scaledMarkerRect(m: Marker, markers: readonly Marker[], font: number): Rect {
  const x = m.x * CELL;
  const y = m.y * CELL;
  const tag = m.label === '' ? { x0: x, y0: y, x1: x, y1: y } : markerTagRect(m, markers); // label が '' はタグを外した印(点だけ)
  const k = markerScale(font);
  const r = { x0: Math.min(x - 7, tag.x0), y0: Math.min(y - 7, tag.y0), x1: Math.max(x + 7, tag.x1), y1: Math.max(y + 7, tag.y1) };
  return { x0: x + (r.x0 - x) * k, y0: y + (r.y0 - y) * k, x1: x + (r.x1 - x) * k, y1: y + (r.y1 - y) * k };
}

/**
 * ピンのまわりに空きがないとき、ピンをずらして探す(マス。引き出し線は元のピンから引く)。
 * 縦の ±0.5 マスあたりのずらしは、placeCalloutScored の上・下の候補がピンの上に重なる位置(切れた所の真ん中など)。
 */
const PIN_SHIFTS: readonly [number, number][] = [
  [0, 0],
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [0, -2],
  [0, 2],
  [-2, 0],
  [2, 0],
  [-3, 0],
  [3, 0],
  // 配線や部品が混んだ図(マルチバイブレータなど)の逃げ場: 近い順に、さらに遠くまで(T164)
  ...Array.from({ length: 13 * 9 }, (_, k): [number, number] => [(k % 13) - 6, Math.floor(k / 13) - 4])
    .filter(([dx, dy]) => Math.abs(dx) > 3 || Math.abs(dy) > 2 || (dx !== 0 && dy !== 0))
    .sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])),
];

type Pt = { x: number; y: number };

/** 線分 ab と cd が交わるか(端の接触も含む)。 */
function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const cross = (o: Pt, p: Pt, q: Pt): number => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const on = (p: Pt, q: Pt, r: Pt): boolean =>
    Math.min(p.x, q.x) <= r.x && r.x <= Math.max(p.x, q.x) && Math.min(p.y, q.y) <= r.y && r.y <= Math.max(p.y, q.y);
  return (d1 === 0 && on(c, d, a)) || (d2 === 0 && on(c, d, b)) || (d3 === 0 && on(a, b, c)) || (d4 === 0 && on(a, b, d));
}

const insideRect = (r: Rect, p: Pt): boolean => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;

/** 線分 pin–end が長方形 r にかかるか(内側に入る・辺を横切る)。 */
function segmentHitsRect(r: Rect, pin: Pt, end: Pt): boolean {
  const corners = [
    { x: r.x0, y: r.y0 },
    { x: r.x1, y: r.y0 },
    { x: r.x1, y: r.y1 },
    { x: r.x0, y: r.y1 },
  ];
  return insideRect(r, end) || corners.some((c, i) => segmentsCross(c, corners[(i + 1) % 4]!, pin, end));
}

/** 引き出し線の、ピンから札の縁までの終点。 */
const leaderEnd = (pin: Pt, rect: Rect): Pt => ({ x: Math.min(Math.max(pin.x, rect.x0), rect.x1), y: Math.min(Math.max(pin.y, rect.y0), rect.y1) });

/**
 * 引き出し線(ピン → 札の縁)が、配線か部品の記号を横切るか(ピンが乗っている配線・部品は除く)。横切ると配線と見まちがえる。
 * texts を渡すと、値の文字(大きくしたもの)にかかる場合も横切るとみなす(T160)。
 */
export function leaderCrosses(board: BoardState, pin: Pt, rect: Rect, texts: readonly Rect[] = [], wiresOk = false, partsOk = false): boolean {
  const end = leaderEnd(pin, rect);
  if (Math.hypot(end.x - pin.x, end.y - pin.y) < 1) return false;
  for (const w of wiresOk ? [] : board.wires) {
    const a = { x: w.from.x * CELL, y: w.from.y * CELL };
    const b = { x: w.to.x * CELL, y: w.to.y * CELL };
    if (segmentsCross(a, b, pin, pin)) continue; // ピンが乗っている配線
    if (segmentsCross(a, b, pin, end)) return true;
  }
  for (const part of partsOk ? [] : board.parts) {
    const r = bodyRect(part);
    if (insideRect(r, pin)) continue;
    if (segmentHitsRect(r, pin, end)) return true;
  }
  return texts.some((r) => segmentHitsRect(r, pin, end));
}

function placeOne(
  board: BoardState,
  markers: Marker[],
  note: FigureNote,
  used: Rect[],
  visible: Rect,
  bounds: Rect,
  font: number,
  texts: readonly Rect[],
  wideX: number,
): { rect: Rect; spot: NoteSpot } | null {
  const h = noteHeight(font);
  const w = noteWidth(note.text, font, note.kind);
  const spots = note.spots ?? [{ pin: note.pin, angle: 0 }];
  const over = 16 + h / 2; // ピンをこれだけ上下にずらすと、下・上の候補がピンを中心にした位置になる
  // 電流の札は、まず長い区間から順にそのそば(遊ぶ画面と同じ)。次に最初の付け先のまわりを、ピンをずらして探す。
  // ピンの上に重ねる位置を先に試す(部品・印のピンでは部品・印に重なるので選ばれない。格子の点の吹き出しが、切れた所などの上に乗る)
  // 印のタグの札(tag)は、引き出し線が配線に沿わないよう、ピンの少し右の上か下に置く(札の左端がピンより右 = 線は斜めになる)
  // 札の置き場所の候補(ピンの右の上・下。引き出し線は鉛直から 24° 以上かたむく)。ピンに近い順
  const tagRects: Rect[] = [];
  if (note.tag) {
    const p = note.pin;
    for (let up = -200; up <= 200; up += 10) {
      for (let dx = 20; dx <= 220; dx += 10) {
        const rect = { x0: p.x + dx, y0: p.y + up - h / 2, x1: p.x + dx + w, y1: p.y + up + h / 2 };
        const gap = Math.max(0, p.y - rect.y1, rect.y0 - p.y);
        if (dx >= 0.45 * gap) tagRects.push(rect);
      }
    }
    tagRects.sort((a, b) => Math.hypot(a.x0 - p.x, (a.y0 + a.y1) / 2 - p.y) - Math.hypot(b.x0 - p.x, (b.y0 + b.y1) / 2 - p.y));
  }
  const tries: { spot: NoteSpot; dx: number; dy: number }[] = [
    ...spots.map((spot) => ({ spot, dx: 0, dy: 0 })),
    ...[[0, over] as const, [0, -over] as const, ...PIN_SHIFTS.slice(1).map(([dx, dy]) => [dx * CELL, dy * CELL] as const)].map(([dx, dy]) => ({
      spot: spots[0],
      dx,
      dy,
    })),
  ];
  // 範囲の中で引き出し線が何も横切らない場所がなければ、横に広げた範囲(図は縦で縮むことが多く、横は空いている)で探し直す。
  // それでもなければ、横切る場所を使う。
  let fallback: { rect: Rect; spot: NoteSpot } | null = null;
  for (const wide of wideX > 0 ? [0, wideX] : [0]) {
    const vis = wide === 0 ? visible : { ...visible, x0: visible.x0 - wide, x1: visible.x1 + wide };
    // 印のタグの札: 配線や部品の枠とは斜めに交わってよい(沿って重なるのが困る)が、値の文字は横切らない
    for (const cand of note.tag ? tagRects : []) {
      const { rect, free } = placeCalloutScored(board, markers, note.pin, w, used, vis, h, bounds, [cand]);
      if (free && !leaderCrosses(board, note.pin, rect, texts, true, true)) return { rect, spot: spots[0] };
    }
    for (const { spot, dx, dy } of tries) {
      const { rect, free } = placeCalloutScored(board, markers, { x: spot.pin.x + dx, y: spot.pin.y + dy }, w, used, vis, h, bounds);
      if (!free) continue;
      if (!leaderCrosses(board, spot.pin, rect, texts)) return { rect, spot };
      if (wide === 0) fallback ??= { rect, spot }; // 引き出し線が横切るものは、ほかになければ使う
    }
  }
  return fallback;
}

/**
 * 札・吹き出しを、部品(記号の枠 `partBox`)・配線・値の文字・すでに置いたもの(taken を含む)に重ならない所に置く。
 * 吹き出し → 数値の札 → 電流の札の順に置く(問いの方が大事)。どこにも置けないものは `rest`(図の外の下に文字で出す)。
 * visible は置いてよい範囲、font は文字の大きさ、bounds は値の文字の置き場の計算に使う盤の枠(`boardRect`)。
 */
export function placeNotes(
  board: BoardState,
  markers: Marker[],
  notes: readonly FigureNote[],
  visible: Rect,
  bounds: Rect,
  font: number,
  taken: readonly Rect[] = [],
  wideX = WIDE_EXTRA_X,
): { placed: PlacedNote[]; rest: FigureNote[] } {
  const ordered = (['callout', 'reading', 'current'] as const).flatMap((k) => notes.filter((n) => n.kind === k));
  // 部品の記号(電流計の丸など)と、大きくした値の文字・印のタグも避ける(placeCalloutScored は部品を端子どうしの線、文字と印を元の大きさで見る)
  const texts = scaledLabelRects(board, markers, bounds, font);
  const used = [
    ...taken,
    ...board.parts.map(bodyRect),
    ...texts,
    ...markers.filter((m) => !m.rail).map((m) => scaledMarkerRect(m, markers, font)),
  ];
  const placed: PlacedNote[] = [];
  const rest: FigureNote[] = [];
  for (const note of ordered) {
    const found = placeOne(board, markers, note, used, visible, bounds, font, texts, wideX);
    if (!found) {
      rest.push(note);
      continue;
    }
    const { rect, spot } = found;
    used.push(rect);
    const { pin } = spot;
    const nx = Math.min(Math.max(pin.x, rect.x0), rect.x1);
    const ny = Math.min(Math.max(pin.y, rect.y0), rect.y1);
    const far = Math.hypot(nx - pin.x, ny - pin.y) > (note.kind === 'callout' ? 0 : LEADER_MIN);
    placed.push({ ...note, pin, rect, angle: spot.angle, leader: far ? { x1: pin.x, y1: pin.y, x2: nx, y2: ny } : null });
  }
  return { placed, rest };
}

/** 詰めた置き場所で、回路の範囲から横に広げてよい幅(px)。 */
const COMPACT_MARGIN_X = 20;

/**
 * 詰めた置き場所の範囲(T180): 横は回路の範囲からほとんど広げず、縦は図の箱の縦横比になるまで広げる。
 * 横長の図は幅で縮むので、札を横に置くとさらに縮んで文字が小さくなる。縦に空いた所へ置けば縮まない。
 */
export function compactVisible(content: BoxRect, box: FigBox = PHONE_BOX): Rect {
  const room = Math.max(NOTE_MARGIN_Y, ((content.w * box.h) / box.w - content.h) / 2);
  return { x0: content.x - COMPACT_MARGIN_X, y0: content.y - room, x1: content.x + content.w + COMPACT_MARGIN_X, y1: content.y + content.h + room };
}

/** 2 つの置き方のうち、よい方が b なら true: 図の外に出した札が少ない方、同じなら文字が小さくて済む(図が広がらない)方。 */
export const preferLayout = (a: { rest: readonly unknown[]; font: number }, b: { rest: readonly unknown[]; font: number }): boolean =>
  b.rest.length < a.rest.length || (b.rest.length === a.rest.length && b.font < a.font);

/** 図の表示の範囲: 回路の範囲(content)に、置いた札などの長方形が入るように広げたもの(pad はその外側の余白)。 */
export function figureViewBox(content: BoxRect, rects: readonly Rect[], pad = 6): BoxRect {
  let x0 = content.x;
  let y0 = content.y;
  let x1 = content.x + content.w;
  let y1 = content.y + content.h;
  for (const r of rects) {
    x0 = Math.min(x0, r.x0 - pad);
    y0 = Math.min(y0, r.y0 - pad);
    x1 = Math.max(x1, r.x1 + pad);
    y1 = Math.max(y1, r.y1 + pad);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * 図の表示の範囲に入れる印の長方形: 拡大した OUT などの印(点とタグ)と、レールの左の「GND」の文字と接地記号。
 * 図では印の文字を拡大するので、これを範囲に入れないと図の端で切れる(T162)。
 */
export function markRects(markers: readonly Marker[], font: number): Rect[] {
  const rects = markers.filter((m) => !m.rail && m.label !== 'GND').map((m) => scaledMarkerRect(m, markers, font));
  const sym = railSymbolAt(markers.filter((m) => m.rail));
  if (sym) rects.push({ x0: sym.x - font * 1.3, y0: sym.y - 8 - font, x1: sym.x + font * 1.3, y1: sym.y + 18 });
  return rects;
}
