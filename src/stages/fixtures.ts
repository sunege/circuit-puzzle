import { wireGridPoints } from '../board/layout';
import type { BoardState, GridPoint, PlacedPart } from '../board/model';
import { terminalPositions } from '../board/shape';
import type { MarkerRules } from '../board/markers';
import type { StageDef } from './types';

// 動かせる固定部品(電池・信号源)と OUT(T87)。純粋。

const key = (p: GridPoint): string => `${p.x},${p.y}`;

/** 固定の配線の線分上のすべての格子点。 */
function fixedWirePoints(stage: StageDef): Set<string> {
  const out = new Set<string>();
  for (const w of stage.fixedWires ?? []) for (const p of wireGridPoints(w)) out.add(key(p));
  return out;
}

const partCache = new WeakMap<StageDef, ReadonlySet<string>>();
const markerCache = new WeakMap<StageDef, ReadonlySet<string>>();

/**
 * 動かせる固定部品の id。種類が電池か信号源で、面の定義の位置で、どの端子も
 * 他の固定部品の端子・固定の配線の線分上の点・マーカー(OUT など)と重ならないもの。ステージごとにメモ化。
 * 故障の面(T104)は盤を編集できないので、電源も OUT も動かせない(どちらも空)。
 */
export function movableFixedPartIds(stage: StageDef): ReadonlySet<string> {
  const hit = partCache.get(stage);
  if (hit) return hit;
  const wirePts = fixedWirePoints(stage);
  const markerPts = new Set(stage.markers.map(key));
  const out = new Set<string>();
  for (const part of stage.fault ? [] : stage.fixedParts) {
    if (part.type !== 'battery' && part.type !== 'acSource') continue;
    const others = new Set(stage.fixedParts.filter((p) => p.id !== part.id).flatMap((p) => terminalPositions(p).map(key)));
    const blocked = terminalPositions(part).some((t) => {
      const k = key(t);
      return others.has(k) || wirePts.has(k) || markerPts.has(k);
    });
    if (!blocked) out.add(part.id);
  }
  partCache.set(stage, out);
  return out;
}

/** 動かせる OUT のラベル。`stage.markers` のうち、点が固定部品の端子・固定の配線の線分上の点と重ならないもの。 */
export function movableMarkerLabels(stage: StageDef): ReadonlySet<string> {
  const hit = markerCache.get(stage);
  if (hit) return hit;
  const blocked = fixedWirePoints(stage);
  for (const p of stage.fixedParts) for (const t of terminalPositions(p)) blocked.add(key(t));
  const out = new Set(stage.markers.filter((m) => !stage.fault && !m.rail && m.label !== 'GND' && !blocked.has(key(m))).map((m) => m.label));
  markerCache.set(stage, out);
  return out;
}

/** OUT を動かすときの面の情報(`validateBoard` の `constraints.markers` と `markerCheck` が使う)。 */
export function markerRulesOf(stage: StageDef): MarkerRules {
  const rules: MarkerRules = { cols: stage.board.cols, rows: stage.board.rows, groundY: stage.ground.y, home: stage.markers, movable: movableMarkerLabels(stage) };
  if (stage.lab) rules.lab = true;
  return rules;
}

/** キーの順に依らない値の比べ方(部品の params など、JSON で表せる値用)。 */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * 保存した盤が別の面の盤になっているか。面の `fixedParts` にない id の固定部品がある、
 * 同じ id で種類が違う固定部品がある、または面の `fixedParts` の部品が(固定として)盤にない。面の作り直し(id の付け替え)のあとに起きる。
 */
export function isStaleBoard(stage: StageDef, board: BoardState): boolean {
  const missing = stage.fixedParts.some((f) => !board.parts.some((p) => p.fixed && p.id === f.id));
  return (
    missing ||
    board.parts.some((p) => {
      if (!p.fixed) return false;
      const def = stage.fixedParts.find((f) => f.id === p.id);
      return !def || def.type !== p.type;
    })
  );
}

/**
 * セーブから戻した盤面を面の定義に合わせる(gotoStage が使う)。面の `fixedParts` にない固定部品は消す。
 * 面の定義にある固定部品は、いつも定義の中身に置き換える(動かせるものだけ位置・向きを保存から残す)。
 * 動かせない OUT の markerMoves は消す。中身がすべて同じなら同じ参照。
 */
export function restoreFixtures(stage: StageDef, board: BoardState): BoardState {
  const movable = movableFixedPartIds(stage);
  let changed = false;
  const parts: PlacedPart[] = [];
  for (const p of board.parts) {
    const def = stage.fixedParts.find((f) => f.id === p.id);
    if (!def) {
      if (p.fixed) changed = true; // 古い面の固定部品は消す
      else parts.push(p);
      continue;
    }
    const next: PlacedPart = movable.has(p.id) ? { ...def, x: p.x, y: p.y, rot: p.rot, fixed: true } : { ...def, fixed: true };
    if (sameValue(next, p)) parts.push(p);
    else {
      changed = true;
      parts.push(next);
    }
  }
  let next: BoardState = changed ? { ...board, parts } : board;
  if (!stage.lab && next.markerOff !== undefined) {
    next = { ...next };
    delete next.markerOff; // 測定点を消せるのは実験室だけ(T90)
  }
  const moves = board.markerMoves;
  if (moves) {
    const labels = movableMarkerLabels(stage);
    const kept = Object.entries(moves).filter(([label]) => labels.has(label));
    if (kept.length !== Object.keys(moves).length) {
      next = { ...next, markerMoves: Object.fromEntries(kept) };
      if (kept.length === 0) delete next.markerMoves;
    }
  }
  return next;
}
