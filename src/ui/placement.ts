import { CATALOG, LAB_ONLY_TYPES, PART_TYPES } from '../board/catalog';
import { placementConflict } from '../board/layout';
import { BOX_INSIDE, boxBlocks, partBoxProblem } from '../board/blackBox';
import { defaultItemKey, hasItemValue, itemKey, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { addPart, defaultTiming, movePart, rotatePart, terminalPositions } from '../board/model';
import type { BoardState, GridPoint, NewPart, PartType, PlacedPart, Rot, ValuedType } from '../board/model';
import { MARKER_LAST, MARKER_MAX, addMarker, firstOffMarker, markerMoveProblem, moveMarker, removeMarker } from '../board/markers';
import { labUnlockedTypes, placeableItemCount, stockKeys } from '../game/progress';
import { ownedCount } from './handBridge';
import type { SaveData } from '../game/progress';
import { LAB_DEFAULT_SOURCE } from '../stages/lab';
import { markerRulesOf } from '../stages/fixtures';
import { isFreeStage, isInventoryFree, isTimingLocked, typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';
import { CELL, isForkShaped, isWideShaped, partBox, rotatePx } from './board/geometry';

// 盤面の編集で使う純粋な計算。DOM には触れない。

type StageLike = Pick<StageDef, 'board' | 'limits' | 'allowedValues' | 'lab' | 'custom' | 'lesson' | 'blackBox'> & { ground?: StageDef['ground']; switchEvents?: StageDef['switchEvents']; durationS?: number };

/** 部品の本体(端子を除く中央部)の当たり判定の、中心からの半長(ワールド px)。端子は ±40 にある。 */
const BODY_HALF_LENGTH = 24;
/** 当たり判定の半幅の下限(ワールド px)と、画面上の最小の半幅(px)。画面上で 44 px 以上にする。 */
const BODY_MIN_HALF_WIDTH = 16;
const TAP_HALF_SCREEN_PX = 22;

/** 2 端子でない部品(当たりを選択の枠にそろえる。T204)。 */
export function isBigShaped(type: PlacedPart['type']): boolean {
  return isWideShaped(type) || isForkShaped(type) || type === 'pot';
}

/** 盤面に置いてある数(固定部品は数えない)。 */
export function placedCount(board: BoardState, type: PartType): number {
  return board.parts.filter((p) => p.type === type && !p.fixed).length;
}

/** 盤面に置いてある、その品物の数(固定部品は数えない)。 */
export function placedItemCount(board: BoardState, key: ItemKey): number {
  return board.parts.filter((p) => !p.fixed && partItemKey(p) === key).length;
}

/** その値が面の allowedValues で許されるか(値のない種類・制限のない面は許す)。 */
function valueAllowed(stage: StageLike, type: PartType, value: number | undefined): boolean {
  if (value === undefined) return true;
  const allowed = stage.allowedValues?.[type as ValuedType];
  return allowed === undefined || allowed.includes(value);
}

/**
 * その品物をあと何個置けるか。save があれば品物ごとの手持ちも見る(placeableItemCount)、
 * なければ「種類の上限 − 置いたその種類の数」。キーが不正・allowedValues にない値は 0。
 */
export function availableCount(stage: StageLike, board: BoardState, key: ItemKey, save?: SaveData): number {
  if (save) return placeableItemCount(save, stage, board, key);
  const item = parseItemKey(key);
  if (!item || !valueAllowed(stage, item.type, item.value)) return 0;
  return Math.max(0, typeLimitOf(stage, item.type) - placedCount(board, item.type));
}

/** 置けるか(ok)、面の上限で置けない(stageLimit)、手持ち不足で置けない(inventory)。 */
export type AvailabilityReason = 'ok' | 'stageLimit' | 'inventory';

/** その種類を盤に置いた数が、面の上限に達しているか(上限 0 の種類も true)。 */
export function typeLimitReached(stage: StageLike, board: BoardState, type: PartType): boolean {
  return placedCount(board, type) >= typeLimitOf(stage, type);
}

/**
 * その品物をあと置けるか、置けないなら理由は何か。
 * その種類を置いた数が面の上限に達していれば「面の上限」(買い足しても増えない)、そうでなければ「手持ち不足」。
 */
export function availabilityReason(save: SaveData, stage: StageLike, board: BoardState, key: ItemKey): AvailabilityReason {
  if (availableCount(stage, board, key, save) > 0) return 'ok';
  const item = parseItemKey(key);
  return !item || typeLimitReached(stage, board, item.type) ? 'stageLimit' : 'inventory';
}

/**
 * トレイに並べる部品の種類(プレイヤーが置けるもの)。上限のある面は limits が 1 以上の種類。
 * 自由な面は、電池を除く置ける種類のうち、手持ちが 1 個以上あるか、ショップで買える種類(save がなければ全部)。
 * 実験室(T89)は電池・信号源を含み、開放済みの種類(`labUnlockedTypes`。save がなければ全部)。
 */
export function trayTypes(stage: StageLike, save?: SaveData): PartType[] {
  return PART_TYPES.filter((t) => trayTypeShown(stage, t, save));
}

/** その種類がトレイに出るか(`trayTypes` の 1 種類分。まとまりの仲間を絞るのにも使う。T120)。 */
export function trayTypeShown(stage: Pick<StageDef, 'limits' | 'lab'>, t: PartType, save?: SaveData): boolean {
  if ((!CATALOG[t].placeable && !LAB_ONLY_TYPES.includes(t)) || typeLimitOf(stage, t) <= 0) return false;
  if (stage.lab && save) return labUnlockedTypes().includes(t);
  if (!isFreeStage(stage) || !save) return true;
  return stockKeys(save, t).length > 0;
}

/**
 * トレイにカードを出す、その種類の品物(手持ちが 1 個以上で、allowedValues で許される値)。値の小さい順。
 * 値のない種類は、持っていれば type だけ。実験室(T89)・自作の問題(T108)は手持ちによらず、値の候補のすべて(allowedValues で許される値)。
 */
export function trayItems(save: SaveData, stage: StageLike, type: PartType): ItemKey[] {
  if (isInventoryFree(stage)) {
    if (!hasItemValue(type)) return [type];
    const values = stage.allowedValues?.[type as ValuedType] ?? CATALOG[type].candidates ?? []; // 実験室のコンデンサは allowedValues が 1 nF〜(T92)
    return [...values].sort((a, b) => a - b).map((v) => itemKey(type, v));
  }
  const items: { key: ItemKey; value: number }[] = [];
  // 使える値が決まっている種類は「使える値 ∩ 在庫」、そのほかは手持ち(T241 で画面を直す)
  const keys = stage.allowedValues?.[type as ValuedType] ? stockKeys(save, type) : save.hand;
  for (const key of keys) {
    const item = parseItemKey(key);
    if (!item || item.type !== type || !valueAllowed(stage, type, item.value)) continue;
    items.push({ key, value: item.value ?? 0 });
  }
  return items.sort((a, b) => a.value - b.value).map((i) => i.key);
}

/** 「交換」で差し替えられる品物と、その余りの数。 */
export interface SwapOption {
  key: ItemKey;
  left: number;
}

/**
 * 置いた部品と差し替えられる、同じ種類の別の値の品物(手持ち − 盤上のその品物 が 1 以上)。値の小さい順。
 * 値を持たない種類は null(「交換」を出さない)。種類の数は変わらないので面の上限は見ない。
 */
export function swapOptions(save: SaveData, stage: StageLike, board: BoardState, part: PlacedPart): SwapOption[] | null {
  if (!hasItemValue(part.type)) return null;
  const current = partItemKey(part);
  const options: SwapOption[] = [];
  for (const key of trayItems(save, stage, part.type)) {
    if (key === current) continue;
    const left = ownedCount(save, key) - placedItemCount(board, key);
    if (left > 0) options.push({ key, left });
  }
  return options;
}

/** 端子がすべて盤面の中にあるか。 */
export function insideBoard(part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>, cols: number, rows: number): boolean {
  return terminalPositions(part).every((t) => t.x >= 0 && t.x < cols && t.y >= 0 && t.y < rows);
}

/** ワールド座標の点を、部品の基準点にするべき格子点へ丸める。部品の中央(基準点から 1 マス右)が点に来る。 */
export function snapPlacement(wx: number, wy: number): { x: number; y: number } {
  return { x: Math.round(wx / CELL - 1), y: Math.round(wy / CELL) };
}

/** 置く・動かす・回す操作の結果。できなければ理由(UI に出す日本語)。 */
export type EditResult = { ok: true; board: BoardState } | { ok: false; reason: string };

const fail = (reason: string): EditResult => ({ ok: false, reason });
const REASON_OUTSIDE = '盤面の外には置けません';
const REASON_ROTATE_OUTSIDE = '回せません(盤面の外)';
const REASON_LIMIT = 'これ以上は置けません';

/** 置けるか調べて、置けたら部品を足した盤面を返す。値はキーの品物のもの。 */
export function placeCheck(
  board: BoardState,
  stage: StageLike,
  key: ItemKey,
  x: number,
  y: number,
  save?: SaveData,
  rot: Rot = 0,
): EditResult {
  const item = parseItemKey(key);
  if (!item || (!CATALOG[item.type].placeable && !LAB_ONLY_TYPES.includes(item.type))) return fail('この部品は置けません');
  const { type, value } = item;
  if (availableCount(stage, board, key, save) <= 0) return fail(REASON_LIMIT);
  if (!insideBoard({ type, x, y, rot }, stage.board.cols, stage.board.rows)) return fail(REASON_OUTSIDE);
  const conflict = placementConflict(board, { type, x, y, rot }, undefined, stage.ground?.y) ?? partBoxProblem(stage.blackBox, { type, x, y, rot }); // 箱の中には置けない(T106)
  if (conflict) return fail(conflict);
  const spec: NewPart = value === undefined ? { type, x, y } : { type, x, y, value };
  if (rot !== 0) spec.rot = rot;
  if (type === 'acSource') spec.params = { ...LAB_DEFAULT_SOURCE }; // 実験室の信号源(T89)
  // 時刻を決められる面では、スイッチ類に既定のタイミングを付ける(T70)
  if ((type === 'switch' || type === 'spdt') && !isTimingLocked(stage)) spec.timing = defaultTiming(stage.durationS ?? 3);
  return { ok: true, board: addPart(board, spec) };
}

/** 置けなければ(キーが不正・盤面の外・上限超え・品物が尽きた・重なり)null。置けたら部品を足した盤面。 */
export function tryPlace(
  board: BoardState,
  stage: StageLike,
  key: ItemKey,
  x: number,
  y: number,
  save?: SaveData,
): BoardState | null {
  const r = placeCheck(board, stage, key, x, y, save);
  return r.ok ? r.board : null;
}

/**
 * 動かせるか調べる。同じ位置なら同じ盤面を返す。
 * movable(`movableFixedPartIds`)に入っている固定部品も動かせる(T87)。
 */
export function moveCheck(
  board: BoardState,
  stage: StageLike,
  id: string,
  x: number,
  y: number,
  movable?: ReadonlySet<string>,
): EditResult {
  const part = board.parts.find((p) => p.id === id);
  if (!part || (part.fixed && !movable?.has(id))) return fail('動かせません');
  if (!insideBoard({ ...part, x, y }, stage.board.cols, stage.board.rows)) return fail(REASON_OUTSIDE);
  const next = movePart(board, id, x, y, { allowFixed: part.fixed === true });
  if (next === board) return { ok: true, board };
  const conflict = placementConflict(next, { ...part, x, y }, id, stage.ground?.y) ?? partBoxProblem(stage.blackBox, { ...part, x, y });
  return conflict ? fail(conflict) : { ok: true, board: next };
}

/** 動かせなければ(盤面の外・固定部品・部品なし・重なり)null。同じ位置なら同じ盤面を返す。 */
export function tryMove(board: BoardState, stage: StageLike, id: string, x: number, y: number): BoardState | null {
  const r = moveCheck(board, stage, id, x, y);
  return r.ok ? r.board : null;
}

/**
 * 回し直すときに基準点をずらす候補。ずらさない (0,0) が最初で、あとはマンハッタン距離 1 → 2 の順。
 * 同じ距離では 上・右・下・左 の順(距離 2 は 真上から時計回り)。
 */
export const ROTATE_SHIFTS: readonly { dx: number; dy: number }[] = [
  { dx: 0, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: -2 },
  { dx: 1, dy: -1 },
  { dx: 2, dy: 0 },
  { dx: 1, dy: 1 },
  { dx: 0, dy: 2 },
  { dx: -1, dy: 1 },
  { dx: -2, dy: 0 },
  { dx: -1, dy: -1 },
];

/**
 * 中心を軸に 90° 回せるか調べる。回した位置が盤の外に出る・ほかと重なるときは、
 * 基準点を `ROTATE_SHIFTS` の順にずらして、置ける最初の位置で回す。どれもだめなら理由を返す。
 * movable に入っている固定部品も回せる(T87)。
 */
export function rotateCheck(board: BoardState, stage: StageLike, id: string, movable?: ReadonlySet<string>): EditResult {
  const part = board.parts.find((p) => p.id === id);
  if (!part || (part.fixed && !movable?.has(id))) return fail('回せません');
  let reason = REASON_ROTATE_OUTSIDE;
  for (const shift of ROTATE_SHIFTS) {
    const next = rotatePart(board, id, shift, { allowFixed: part.fixed === true });
    const turned = next.parts.find((p) => p.id === id);
    if (!turned) continue;
    if (!insideBoard(turned, stage.board.cols, stage.board.rows)) continue;
    const conflict = placementConflict(next, turned, id, stage.ground?.y) ?? partBoxProblem(stage.blackBox, turned);
    if (!conflict) return { ok: true, board: next };
    reason = conflict; // 盤の中に収まる候補があるのに重なるときは、重なりを理由にする
  }
  return fail(reason);
}

/**
 * OUT を `to` へ動かせるか調べる(T87)。動かせないラベル・盤の外・GND レールの行・部品の本体の点・
 * ほかのマーカーと同じ点なら理由。動かせたら、その点に端点があった配線も一緒に動かした盤面(同じ点なら同じ盤面)。
 * board は固定部品込み。
 */
export function markerCheck(board: BoardState, stage: StageDef, label: string, to: GridPoint): EditResult {
  const home = stage.markers.find((m) => m.label === label && !m.rail);
  const problem = markerMoveProblem(board, label, to, markerRulesOf(stage)) ?? (stage.blackBox && boxBlocks(stage.blackBox, to) ? BOX_INSIDE : null);
  if (!home || problem) return fail(problem ?? '動かせません');
  return { ok: true, board: moveMarker(board, label, to, home) };
}

/**
 * 実験室で測定点を `to` に足せるか調べる(T90)。消えている測定点のうち番号の小さいラベルを出す。
 * 残りがなければ理由。置けない点(盤の外・GND レール・部品の本体・ほかの測定点)なら markerCheck と同じ理由。board は固定部品込み。
 */
export function markerAddCheck(board: BoardState, stage: StageDef, to: GridPoint): EditResult {
  const rules = markerRulesOf(stage);
  const label = stage.lab ? firstOffMarker(board, rules) : null;
  const home = stage.markers.find((m) => m.label === label && !m.rail);
  if (!label || !home) return fail(MARKER_MAX);
  const problem = markerMoveProblem(board, label, to, rules);
  if (problem) return fail(problem);
  return { ok: true, board: addMarker(board, label, to, home) };
}

/** 実験室で測定点を消せるか調べる(T90)。最後の 1 つは理由。消しても配線は残る。 */
export function markerRemoveCheck(board: BoardState, stage: StageDef, label: string): EditResult {
  const rules = markerRulesOf(stage);
  if (!stage.lab || !rules.home.some((m) => m.label === label && !m.rail)) return fail('この測定点は消せません');
  const left = rules.home.filter((m) => !m.rail && !(board.markerOff ?? []).includes(m.label) && m.label !== label);
  if (left.length === 0) return fail(MARKER_LAST);
  return { ok: true, board: removeMarker(board, label) };
}

/** 90° 回す。固定部品・部品なし、どこへずらしても置けないなら null。 */
export function tryRotate(board: BoardState, stage: StageLike, id: string): BoardState | null {
  const r = rotateCheck(board, stage, id);
  return r.ok ? r.board : null;
}

/**
 * ワールド座標 (wx, wy) にある、選べる部品の id。なければ null。固定部品は withFixed が true なら含め、
 * 集合なら(動かせる固定部品 `movableFixedPartIds`。T88)そこに入るものだけ含める。
 * 2 端子の部品の当たりは本体(端子の間の中央部)だけ。端子の上は配線(T12)に空けておく。
 * 2 端子でない部品(T204)は選択の枠 `partBox` の四角全体(端子の点は `pickTarget` が優先する)。
 * 重なっていれば中心に近い方を返す。scale は盤面の拡大率で、画面上の幅が 44 px 以上になるよう広げる。
 */
export function hitPart(board: BoardState, wx: number, wy: number, scale: number, withFixed: boolean | ReadonlySet<string> = false): string | null {
  const halfWidth = Math.max(BODY_MIN_HALF_WIDTH, TAP_HALF_SCREEN_PX / scale);
  let best: { id: string; d: number } | null = null;
  for (const part of board.parts) {
    if (part.fixed && (withFixed === false || (withFixed !== true && !withFixed.has(part.id)))) continue;
    if (isBigShaped(part.type)) {
      // 2 端子でない部品(オペアンプ・ゲート・トランス・フォーク形・可変抵抗)は、選択の枠(partBox)の四角で当たる
      const box = partBox(part);
      if (wx < box.x || wx > box.x + box.w || wy < box.y || wy > box.y + box.h) continue;
      const d = Math.hypot(wx - (box.x + box.w / 2), wy - (box.y + box.h / 2));
      if (!best || d <= best.d) best = { id: part.id, d };
      continue;
    }
    const [cx, cy] = rotatePx(CELL, 0, part.rot);
    const dx = wx - (part.x * CELL + cx);
    const dy = wy - (part.y * CELL + cy);
    const [ux, uy] = rotatePx(1, 0, part.rot);
    const along = dx * ux + dy * uy;
    const across = -dx * uy + dy * ux;
    if (Math.abs(along) > BODY_HALF_LENGTH || Math.abs(across) > halfWidth) continue;
    const d = Math.hypot(dx, dy);
    if (!best || d <= best.d) best = { id: part.id, d };
  }
  return best ? best.id : null;
}
