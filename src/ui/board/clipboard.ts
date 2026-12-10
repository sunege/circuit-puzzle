import { CATALOG, LAB_ONLY_TYPES, PART_FAMILY_LABELS, familyOf } from '../../board/catalog';
import { itemLabel, partItemKey } from '../../board/items';
import { nextPartId, nextWireId, normalizeWires, terminalPositions } from '../../board/model';
import type { BoardState, GridPoint, PartType, PlacedPart, Wire } from '../../board/model';
import { labUnlockedTypes } from '../../game/progress';
import type { SaveData } from '../../game/progress';
import { valueAllowed } from '../../game/stock';
import { kitHasItem, kitPlaced } from '../../stages/kit';
import { typeLimitOf } from '../../stages/types';
import { availableCount, placedCount } from '../placement';
import type { MultiSelection } from './multiSelect';
import { movedProblem } from './selectionMove';
import type { StageLike } from './selectionMove';

// 部品・配線のコピーと貼り付け(T254)。純粋な計算。DOM にも覚える場所にも触れない(覚えるのは ui/lastClip.ts)。

/** 写した部品と配線。id・固定の印は持たず、座標は写したときのまま。 */
export interface Clip {
  parts: Omit<PlacedPart, 'id' | 'fixed'>[];
  wires: { from: GridPoint; to: GridPoint }[];
}

/** 貼ったものの外接(格子点。部品の端子と配線の端点の最小・最大)。 */
export interface PasteBounds {
  min: GridPoint;
  max: GridPoint;
}

/** 貼り付けの結果。貼れたら新しい盤面と、貼ったものの選択(範囲選択の状態)と外接(次に貼る基準・表示を動かす範囲に使う)。 */
export type PasteResult = { ok: true; board: BoardState; selection: MultiSelection; bounds: PasteBounds } | { ok: false; reason: string };

type PasteStage = StageLike & Parameters<typeof availableCount>[0];

const REASON_NO_ROOM = '置ける場所がありません';
const REASON_NO_PASTE_HERE = 'ここには貼り付けられません';
/** まず試す、コピーした位置からのずれ(マス)。 */
const FIRST_OFFSET = 2;

/** 選んだ部品・配線のうち、固定でないものを写す。何も残らなければ null。 */
export function copySelection(board: BoardState, sel: MultiSelection): Clip | null {
  const parts = board.parts.filter((p) => !p.fixed && sel.parts.includes(p.id)).map(({ id: _id, fixed: _fixed, ...rest }) => ({ ...rest }));
  const wires = board.wires.filter((w) => !w.fixed && sel.wires.includes(w.id)).map((w) => ({ from: { ...w.from }, to: { ...w.to } }));
  return parts.length + wires.length === 0 ? null : { parts, wires };
}

/** 「コピーしました(部品 3 個・配線 4 本)」。 */
export function copiedText(clip: Clip): string {
  const items = [clip.parts.length > 0 ? `部品 ${clip.parts.length} 個` : '', clip.wires.length > 0 ? `配線 ${clip.wires.length} 本` : ''];
  return `コピーしました(${items.filter((t) => t !== '').join('・')})`;
}

/** その面にこのまま貼れない理由(貼れるなら null)。一部だけ貼ることはしない。 */
export function pasteProblem(board: BoardState, stage: PasteStage, clip: Clip, save?: SaveData): string | null {
  const counts = new Map<PartType, number>();
  for (const p of clip.parts) counts.set(p.type, (counts.get(p.type) ?? 0) + 1);
  const unusable = (type: PartType): string => `このステージでは使えない部品が入っています(${CATALOG[type].label})`;
  for (const type of counts.keys()) {
    const placeable = CATALOG[type].placeable || LAB_ONLY_TYPES.includes(type);
    const locked = stage.lab === true && save !== undefined && !labUnlockedTypes(save).includes(type);
    if (!placeable || locked || typeLimitOf(stage, type) <= 0) return unusable(type);
  }
  if (stage.kit) {
    // 部品セットの面は、値が values にあり、種類ごとに「貼る数 ≤ count − 盤上」(T258・T264)
    for (const p of clip.parts) if (!kitHasItem(stage.kit, p.type, p.value)) return unusable(p.type);
    const byUnit = new Map<string, { type: PartType; n: number }>();
    for (const [type, n] of counts) {
      const unit = familyOf(type) ?? type;
      byUnit.set(unit, { type, n: (byUnit.get(unit)?.n ?? 0) + n });
    }
    for (const { type, n } of byUnit.values()) {
      const limit = typeLimitOf(stage, type);
      const family = familyOf(type);
      if (kitPlaced(board, type) + n > limit) return `${family ? PART_FAMILY_LABELS[family] : CATALOG[type].label}がステージの上限(${limit} 個)を超えます`;
    }
    return null;
  }
  for (const [type, n] of counts) {
    const limit = typeLimitOf(stage, type);
    if (placedCount(board, type) + n > limit) return `${CATALOG[type].label}がステージの上限(${limit} 個)を超えます`;
  }
  // 品物ごとに、置くときと同じ availableCount で調べる(上限はここまでで済んでいるので、残るのは値と在庫)
  for (const p of clip.parts) {
    const key = partItemKey(p);
    if (availableCount(stage, board, key, save) > 0) continue;
    return valueAllowed(stage, p.type, p.value) ? `まだ在庫にない値が入っています(${itemLabel(key)})` : unusable(p.type);
  }
  return null;
}

/** 写したものの外接(部品の端子と配線の端点の最小・最大の x・y)。 */
function clipBounds(clip: Clip): { min: GridPoint; max: GridPoint } {
  const points = [...clip.parts.flatMap((p) => terminalPositions(p)), ...clip.wires.flatMap((w) => [w.from, w.to])];
  const xs = points.map((q) => q.x);
  const ys = points.map((q) => q.y);
  return { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) } };
}

/** 写したものの左上。 */
export const clipOrigin = (clip: Clip): GridPoint => clipBounds(clip).min;

/** (dx, dy) ずらして貼ったときの外接。 */
function shiftedBounds(clip: Clip, dx: number, dy: number): PasteBounds {
  const { min, max } = clipBounds(clip);
  return { min: { x: min.x + dx, y: min.y + dy }, max: { x: max.x + dx, y: max.y + dy } };
}

/** 近さ(|dx|+|dy|)・|dy|・|dx| の小さい順。`pasteClipAt` と、塞がっているときの探し方で同じ並べ方を使う。 */
const nearer = (a: { sx: number; sy: number }, b: { sx: number; sy: number }): number =>
  Math.abs(a.sx) + Math.abs(a.sy) - (Math.abs(b.sx) + Math.abs(b.sy)) || Math.abs(a.sy) - Math.abs(b.sy) || Math.abs(a.sx) - Math.abs(b.sx);

/** (dx, dy) ずらして貼った盤面と、貼ったものの id。新しい id はほかと重ならない。 */
function placed(board: BoardState, clip: Clip, dx: number, dy: number): { board: BoardState; parts: Set<string>; wires: Set<string> } {
  let next = board;
  const parts = new Set<string>();
  const wires = new Set<string>();
  for (const p of clip.parts) {
    const part: PlacedPart = { ...p, id: nextPartId(next), x: p.x + dx, y: p.y + dy };
    parts.add(part.id);
    next = { ...next, parts: [...next.parts, part] };
  }
  for (const w of clip.wires) {
    const wire: Wire = { id: nextWireId(next), from: { x: w.from.x + dx, y: w.from.y + dy }, to: { x: w.to.x + dx, y: w.to.y + dy } };
    wires.add(wire.id);
    next = { ...next, wires: [...next.wires, wire] };
  }
  return { board: next, parts, wires };
}

/** (dx, dy) ずらして置けるなら、その結果。置けなければ null。 */
function tryPaste(board: BoardState, stage: PasteStage, clip: Clip, dx: number, dy: number): PasteResult | null {
  const put = placed(board, clip, dx, dy);
  if (movedProblem(put.board, stage, put.parts, put.wires)) return null;
  const next = normalizeWires(put.board);
  // 同じ位置の配線(すでにあるもの)は 1 本にまとめられるので、残った id だけを選ぶ
  return {
    ok: true,
    board: next,
    selection: { parts: [...put.parts], wires: next.wires.filter((w) => put.wires.has(w.id)).map((w) => w.id) },
    bounds: shiftedBounds(clip, dx, dy),
  };
}

/**
 * 貼り付ける。面の決まり(`pasteProblem`)を満たさなければ全体を断る。
 * 位置は、基準の位置(`anchor` = 前に貼った所の左上。なければコピーした所)から (2, 2) ずらした所を先に試す。
 * 置けなければ、そこから近い順(`nearer`)に盤全体の位置を試す(左上からは探さない)。
 * 置けるかの調べ方は平行移動(`movedProblem`)と同じ。貼ったものは範囲選択の状態(selection)と外接(bounds)で返す。
 */
export function pasteClip(board: BoardState, stage: PasteStage, clip: Clip, save?: SaveData, anchor?: GridPoint): PasteResult {
  const problem = pasteProblem(board, stage, clip, save);
  if (problem) return { ok: false, reason: problem };
  const origin = clipOrigin(clip);
  const first = { x: (anchor ?? origin).x + FIRST_OFFSET, y: (anchor ?? origin).y + FIRST_OFFSET };
  const tries: { sx: number; sy: number }[] = [];
  for (let y = 0; y < stage.board.rows; y++) for (let x = 0; x < stage.board.cols; x++) tries.push({ sx: x - first.x, sy: y - first.y });
  tries.sort(nearer);
  for (const t of [{ sx: 0, sy: 0 }, ...tries]) {
    const r = tryPaste(board, stage, clip, first.x - origin.x + t.sx, first.y - origin.y + t.sy);
    if (r) return r;
  }
  return { ok: false, reason: REASON_NO_ROOM };
}

/** 右クリックで貼るとき、`at` からどれだけ離れた所まで探すか(マス。縦横とも)。 */
const NEAR_RANGE = 2;

/**
 * カーソルの近く(格子点 `at`)に貼る。写したものの外接の中心を `at` に合わせ、置けなければ
 * 縦横 2 マス以内のずれを近い順(|dx|+|dy|、同じなら dy、dx の小さい順)に試す。遠くへは探さない。
 * 面の決まり(`pasteProblem`)は `pasteClip` と同じく先に調べる。
 */
export function pasteClipAt(board: BoardState, stage: PasteStage, clip: Clip, at: GridPoint, save?: SaveData): PasteResult {
  const problem = pasteProblem(board, stage, clip, save);
  if (problem) return { ok: false, reason: problem };
  const { min, max } = clipBounds(clip);
  const baseX = at.x - Math.round((min.x + max.x) / 2);
  const baseY = at.y - Math.round((min.y + max.y) / 2);
  const shifts: { sx: number; sy: number }[] = [];
  for (let sy = -NEAR_RANGE; sy <= NEAR_RANGE; sy++) for (let sx = -NEAR_RANGE; sx <= NEAR_RANGE; sx++) shifts.push({ sx, sy });
  shifts.sort(nearer);
  for (const { sx, sy } of shifts) {
    const r = tryPaste(board, stage, clip, baseX + sx, baseY + sy);
    if (r) return r;
  }
  return { ok: false, reason: REASON_NO_PASTE_HERE };
}
