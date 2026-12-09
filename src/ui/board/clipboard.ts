import { CATALOG, LAB_ONLY_TYPES } from '../../board/catalog';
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

/** 貼り付けの結果。貼れたら新しい盤面と、貼ったものの選択(範囲選択の状態)。 */
export type PasteResult = { ok: true; board: BoardState; selection: MultiSelection } | { ok: false; reason: string };

type PasteStage = StageLike & Parameters<typeof availableCount>[0];

const REASON_NO_ROOM = '置ける場所がありません';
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
  const unusable = (type: PartType): string => `この面では使えない部品が入っています(${CATALOG[type].label})`;
  for (const type of counts.keys()) {
    const placeable = CATALOG[type].placeable || LAB_ONLY_TYPES.includes(type);
    const locked = stage.lab === true && save !== undefined && !labUnlockedTypes().includes(type);
    if (!placeable || locked || typeLimitOf(stage, type) <= 0) return unusable(type);
  }
  if (stage.kit) {
    // 部品セットの面は、値が values にあり、種類ごとに「貼る数 ≤ count − 盤上」(T258・T264)
    for (const p of clip.parts) if (!kitHasItem(stage.kit, p.type, p.value)) return unusable(p.type);
    for (const [type, n] of counts) {
      const limit = typeLimitOf(stage, type);
      if (kitPlaced(board, type) + n > limit) return `${CATALOG[type].label}が面の上限(${limit} 個)を超えます`;
    }
    return null;
  }
  for (const [type, n] of counts) {
    const limit = typeLimitOf(stage, type);
    if (placedCount(board, type) + n > limit) return `${CATALOG[type].label}が面の上限(${limit} 個)を超えます`;
  }
  // 品物ごとに、置くときと同じ availableCount で調べる(上限はここまでで済んでいるので、残るのは値と在庫)
  for (const p of clip.parts) {
    const key = partItemKey(p);
    if (availableCount(stage, board, key, save) > 0) continue;
    return valueAllowed(stage, p.type, p.value) ? `まだ在庫にない値が入っています(${itemLabel(key)})` : unusable(p.type);
  }
  return null;
}

/** 写したものの左上(部品の端子と配線の端点の最小の x・y)。 */
function clipOrigin(clip: Clip): GridPoint {
  const points = [...clip.parts.flatMap((p) => terminalPositions(p)), ...clip.wires.flatMap((w) => [w.from, w.to])];
  return { x: Math.min(...points.map((q) => q.x)), y: Math.min(...points.map((q) => q.y)) };
}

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

/**
 * 貼り付ける。面の決まり(`pasteProblem`)を満たさなければ全体を断る。
 * 位置は、コピーした位置から (2, 2) ずらした所を先に試し、置けなければ盤の左上から行ごとに、置ける最初の位置。
 * 置けるかの調べ方は平行移動(`movedProblem`)と同じ。貼ったものは範囲選択の状態(selection)で返す。
 */
export function pasteClip(board: BoardState, stage: PasteStage, clip: Clip, save?: SaveData): PasteResult {
  const problem = pasteProblem(board, stage, clip, save);
  if (problem) return { ok: false, reason: problem };
  const origin = clipOrigin(clip);
  const tries: { dx: number; dy: number }[] = [{ dx: FIRST_OFFSET, dy: FIRST_OFFSET }];
  for (let y = 0; y < stage.board.rows; y++) for (let x = 0; x < stage.board.cols; x++) tries.push({ dx: x - origin.x, dy: y - origin.y });
  for (const { dx, dy } of tries) {
    const put = placed(board, clip, dx, dy);
    const bad = movedProblem(put.board, stage, put.parts, put.wires);
    if (bad) continue;
    const next = normalizeWires(put.board);
    // 同じ位置の配線(すでにあるもの)は 1 本にまとめられるので、残った id だけを選ぶ
    return {
      ok: true,
      board: next,
      selection: { parts: [...put.parts], wires: next.wires.filter((w) => put.wires.has(w.id)).map((w) => w.id) },
    };
  }
  return { ok: false, reason: REASON_NO_ROOM };
}
