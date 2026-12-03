// 進行と経済の純粋ロジック。SaveData を受け取り、新しい SaveData を返す。
import { parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { CATALOG, LAB_ONLY_TYPES, PART_TYPES } from '../board/catalog';
import type { BoardState, PartType, ValuedType } from '../board/model';
import type { SourceParams } from '../sim/types';
import { isInventoryFree, typeLimitOf } from '../stages/types';
import { nextStageId, orderIndex, stageOrder, WORLDS, worldOf } from '../stages/worlds';
import type { WorldDef } from '../stages/worlds';
import type { StageDef } from '../stages/types';
import type { LabSettings } from '../stages/lab';
import { INITIAL_INVENTORY, PART_DEBUT_STAGE, PART_UNLOCK_STAGE, PRICES, REWARD_FIRST_CLEAR, REWARD_PER_STAR, SELL_RATE } from './economy';

export interface StageStars {
  clear: boolean;
  precision: boolean;
  cost: boolean;
}

export interface StageProgress {
  cleared: boolean;
  stars: StageStars;
  lastBoard?: BoardState;
}

/** 実験室(T72)の保存。盤面(省ける)。`source` は T72〜T88 のセーブを読むためだけに残し、書かない(T89。信号源の設定は盤面の部品の params)。 */
export interface LabSave {
  board?: BoardState;
  source?: SourceParams;
  settings?: LabSettings; // 観測時間・盤の大きさ(T91。省くと既定)
  slots?: LabSlot[]; // 名前を付けて保存した回路(T94。新しい順、最大 LAB_SLOT_MAX)
  currentName?: string; // 今開いている・保存した回路の名前(T94。なければ「名前なし」)
}

/** 名前を付けて保存した回路(T94)。 */
export interface LabSlot {
  name: string;
  savedAt: number; // ms(Date.now())
  settings: LabSettings;
  board: BoardState;
}

/** 自作の問題(T108)。key は `customKeyOf(stage)`(ファイルの文字の FNV-1a)。報酬・コインは付けない。 */
export interface CustomEntry {
  key: string;
  stage: StageDef; // id は 0(遊ぶときに customStageId でふる)
  addedAt: number; // ms(Date.now())
  cleared?: true;
  best?: StageStars;
}

/** 実験室の設定を保存する(盤面は残す)。 */
export function saveLabSettings(save: SaveData, settings: LabSettings): SaveData {
  return { ...save, lab: { ...save.lab, settings } };
}

/** 実験室を開く面(id 10 = ワールド 1 のボス。表示の番号は `displayNo`)。 */
export const LAB_UNLOCK_STAGE = 10;

export interface SaveData {
  version: 4;
  coins: number;
  inventory: Record<ItemKey, number>; // 品物ごとの個数(0 の項目はなくてよい)
  stages: Record<number, StageProgress>;
  debutsGranted: number[]; // debut を支給済みの面 id
  lab?: LabSave; // 実験室の盤面と信号源(T72。省ける)
  debugUnlockAll?: true; // デバッグ用の全開放(T79。クリア・星・コインには触れない)
  classroom?: true; // 授業モード(T96。実験室をすぐ使え、すべての部品を置ける。進行・コインは変えない)
  custom?: CustomEntry[]; // 自作の問題(T108。読み込んだ順。省ける)
  learned?: string[]; // 修了した単元の id(T141。修了した順。省ける)
  goods?: string[]; // 買った品物の id(T185。買った順。省ける)
  look?: Look; // 使っている見た目の id(T185。なければ元の見た目)
}

/** 使っている見た目(T185)。盤の色・配線の色の品物の id。 */
export interface Look {
  board?: string;
  wire?: string;
}

export const NO_STARS: StageStars = { clear: false, precision: false, cost: false };

export function priceOf(type: PartType): number | undefined {
  return (PRICES as Partial<Record<PartType, number>>)[type];
}

/** 買えるようになる面(初登場の面。なければ `PART_UNLOCK_STAGE`)。 */
export function debutStageOf(type: PartType): number | undefined {
  return (PART_DEBUT_STAGE as Partial<Record<PartType, number>>)[type] ?? (PART_UNLOCK_STAGE as Partial<Record<PartType, number>>)[type];
}

export function createInitialSave(): SaveData {
  return { version: 4, coins: 0, inventory: { ...INITIAL_INVENTORY }, stages: {}, debutsGranted: [] };
}

export function isCleared(save: SaveData, stageId: number): boolean {
  return save.stages[stageId]?.cleared === true;
}

/** 実験室に入れるか(面 10 をクリア済み。T72)。 */
export function canPlayLab(save: SaveData): boolean {
  return save.debugUnlockAll === true || save.classroom === true || isCleared(save, LAB_UNLOCK_STAGE);
}

/** 実験室の盤面を保存する(`stages` には入れない)。盤面だけを書く(古い `lab.source` は消す)。 */
export function saveLabBoard(save: SaveData, board: BoardState): SaveData {
  const { source: _source, ...rest } = save.lab ?? {};
  return { ...save, lab: { ...rest, board } };
}

/**
 * 実験室のトレイに出す種類(T89): 電池・信号源と、置ける種類のうち「初登場の面をクリア済み」か
 * 「1 個以上持っている」か「全開放(T79)」のもの。`CATALOG` の順。
 */
export function labUnlockedTypes(save: SaveData): PartType[] {
  return PART_TYPES.filter((t) => {
    if (t === 'battery' || LAB_ONLY_TYPES.includes(t)) return true;
    if (!CATALOG[t].placeable) return false;
    const debut = debutStageOf(t);
    return save.debugUnlockAll === true || save.classroom === true || ownedTypeCount(save, t) > 0 || (debut !== undefined && isCleared(save, debut));
  });
}
/** 新しい種類が初登場する面(`PART_DEBUT_STAGE` の値)か。 */
function isDebutStage(stageId: number): boolean {
  return (Object.values(PART_DEBUT_STAGE) as number[]).includes(stageId);
}

/**
 * 面を遊べるようにする面の id(このどれかをクリアすると遊べる。並びの順)。並びの最初の面は null(いつでも遊べる)、
 * 並びにない id は空。ワールドに `opensAfter` があれば、最初の面は `[opensAfter]`、ほかの面は 1 つ前(と、初登場の面を
 * はさまなければ 2 つ前)を同じワールドの中だけで数える(T103)。ないワールドは、ワールドをまたいで並びで数える。
 */
function unlockChain(stageId: number, worlds: readonly WorldDef[]): number[] | null {
  const order = stageOrder(worlds);
  const i = order.indexOf(stageId);
  if (i < 0) return [];
  if (i === 0) return null;
  const world = worldOf(stageId, worlds);
  let seq: readonly number[] = order;
  let j = i;
  if (world?.opensAfter !== undefined) {
    j = world.stages.indexOf(stageId);
    if (j === 0) return [world.opensAfter];
    seq = world.stages;
  }
  if (j === 1 || isDebutStage(seq[j - 1])) return [seq[j - 1]];
  return [seq[j - 2], seq[j - 1]];
}

/**
 * 遊べるか(T50、T73で並び順に): 並びの最初の面、1 つ前の面がクリア済み、または
 * 「2 つ前がクリア済みで、1 つ前が初登場の面でない」。次の 2 面まで先に遊べるが、初登場の面は飛ばせない。
 * `opensAfter` のあるワールドの最初の面は、その面のクリアで遊べ、2 つ前はワールドの中だけで数える(T103)。
 * 並びにない id は遊べない。
 */
export function canPlay(save: SaveData, stageId: number, worlds: readonly WorldDef[] = WORLDS): boolean {
  if (orderIndex(stageId, worlds) < 0) return false;
  if (save.debugUnlockAll === true) return true;
  const chain = unlockChain(stageId, worlds);
  return chain === null || chain.some((id) => isCleared(save, id));
}

/** 解放の条件になる面の id(このどれかをクリアすると遊べる。並びの順)。最初の面・並びにない id は空。 */
export function unlockSources(stageId: number, worlds: readonly WorldDef[] = WORLDS): number[] {
  return unlockChain(stageId, worlds) ?? [];
}

/** 結果シートの「次へ」の行き先: 並びで次の面。最後の面・次の面がまだ遊べないときは null(T103)。 */
export function nextPlayableId(save: SaveData, stageId: number, worlds: readonly WorldDef[] = WORLDS): number | null {
  const next = nextStageId(stageId, worlds);
  return next !== null && canPlay(save, next, worlds) ? next : null;
}

/** その品物の手持ちの数。 */
export function ownedCount(save: SaveData, key: ItemKey): number {
  return save.inventory[key] ?? 0;
}

/** その種類の品物の手持ちの合計(値を問わない)。 */
export function ownedTypeCount(save: SaveData, type: PartType): number {
  let n = 0;
  for (const [key, count] of Object.entries(save.inventory)) if (parseItemKey(key)?.type === type) n += count;
  return n;
}

/** 面に入る。初登場の品物があり、まだ支給していなければ手持ちに足す。 */
export function enterStage(save: SaveData, stage: StageDef): { save: SaveData; granted: Record<ItemKey, number> } {
  if (!stage.debut || save.debutsGranted.includes(stage.id)) return { save, granted: {} };
  const inventory = { ...save.inventory };
  const granted: Record<ItemKey, number> = {};
  for (const [key, n] of Object.entries(stage.debut)) {
    if (n <= 0) continue;
    inventory[key] = (inventory[key] ?? 0) + n;
    granted[key] = n;
  }
  return { save: { ...save, inventory, debutsGranted: [...save.debutsGranted, stage.id] }, granted };
}

/** クリアを記録する。初回は REWARD_FIRST_CLEAR、新しく取った星 1 つごとに REWARD_PER_STAR。 */
export function applyClear(
  save: SaveData,
  stageId: number,
  stars: StageStars,
  board: BoardState,
): { save: SaveData; coinsEarned: number } {
  const prev = save.stages[stageId];
  const prevStars = prev?.stars ?? NO_STARS;
  const merged: StageStars = {
    clear: prevStars.clear || stars.clear,
    precision: prevStars.precision || stars.precision,
    cost: prevStars.cost || stars.cost,
  };
  const newStars =
    Number(merged.clear && !prevStars.clear) +
    Number(merged.precision && !prevStars.precision) +
    Number(merged.cost && !prevStars.cost);
  const coinsEarned = (prev?.cleared ? 0 : REWARD_FIRST_CLEAR) + newStars * REWARD_PER_STAR;
  return {
    save: {
      ...save,
      coins: save.coins + coinsEarned,
      stages: { ...save.stages, [stageId]: { cleared: true, stars: merged, lastBoard: board } },
    },
    coinsEarned,
  };
}

/** 途中の盤面を保存する(クリアの有無は変えない)。 */
export function saveStageBoard(save: SaveData, stageId: number, board: BoardState): SaveData {
  const prev = save.stages[stageId] ?? { cleared: false, stars: { ...NO_STARS } };
  return { ...save, stages: { ...save.stages, [stageId]: { ...prev, lastBoard: board } } };
}

/** 品物の種類の初登場の面をクリア済みで、値段がつき、キーが正しければショップで買える。 */
export function isPurchasable(save: SaveData, key: ItemKey): boolean {
  const item = parseItemKey(key);
  if (!item) return false;
  const debut = debutStageOf(item.type);
  if (debut === undefined || priceOf(item.type) === undefined) return false;
  return save.debugUnlockAll === true || isCleared(save, debut);
}

export function buy(save: SaveData, key: ItemKey): SaveData {
  const item = parseItemKey(key);
  const price = item ? priceOf(item.type) : undefined;
  if (price === undefined || !isPurchasable(save, key)) throw new Error(`${key} はまだ買えません`);
  if (save.coins < price) throw new Error(`コインが足りません(${price} 必要、持っているのは ${save.coins})`);
  return {
    ...save,
    coins: save.coins - price,
    inventory: { ...save.inventory, [key]: ownedCount(save, key) + 1 },
  };
}

export function sell(save: SaveData, key: ItemKey): SaveData {
  const item = parseItemKey(key);
  const price = item ? priceOf(item.type) : undefined;
  if (price === undefined) throw new Error(`${key} は売れません`);
  const have = ownedCount(save, key);
  if (have <= 0) throw new Error(`${key} を持っていません`);
  const inventory = { ...save.inventory };
  if (have === 1) delete inventory[key];
  else inventory[key] = have - 1;
  return { ...save, coins: save.coins + Math.floor(price * SELL_RATE), inventory };
}

type StageLimits = Pick<StageDef, 'limits' | 'allowedValues' | 'lab' | 'custom'>;

/** その品物の値が面の allowedValues で許されるか(値のない種類・制限のない面は許す)。 */
function valueAllowed(stage: StageLimits, type: PartType, value: number | undefined): boolean {
  if (value === undefined) return true;
  const allowed = stage.allowedValues?.[type as ValuedType];
  return allowed === undefined || allowed.includes(value);
}

/**
 * その品物を盤面にあと何個置けるか。面の上限は種類ごと(自由な面は電池 0・ほかは無制限)、手持ちは品物ごとにかかる:
 * min(種類の上限 − 盤上のその種類の数, 手持ちのその品物 − 盤上のその品物の数)、下限 0。
 * 固定部品は数えない。キーが不正、または allowedValues にない値の品物は 0。
 * 実験室(T89)は手持ちを見ない: 開放済みの種類(`labUnlockedTypes`)なら無制限、そうでなければ 0。
 * 自作の問題(T108)も手持ちを見ず、種類の上限 − 盤上のその種類の数。
 */
export function placeableItemCount(save: SaveData, stage: StageLimits, board: BoardState, key: ItemKey): number {
  const item = parseItemKey(key);
  if (!item || !valueAllowed(stage, item.type, item.value)) return 0;
  if (stage.lab) {
    if (!labUnlockedTypes(save).includes(item.type)) return 0;
    const placed = board.parts.filter((p) => !p.fixed && p.type === item.type).length;
    return Math.max(0, typeLimitOf(stage, item.type) - placed); // 電流計は 2 個まで(T183)
  }
  const free = isInventoryFree(stage); // 自作の問題(T108)
  let sameType = 0;
  let sameItem = 0;
  for (const p of board.parts) {
    if (p.fixed || p.type !== item.type) continue;
    sameType++;
    if (partItemKey(p) === key) sameItem++;
  }
  const byLimit = typeLimitOf(stage, item.type) - sameType;
  const byOwned = free ? Infinity : ownedCount(save, key) - sameItem;
  return Math.max(0, Math.min(byLimit, byOwned));
}

/**
 * 前回の盤面を手持ちに合わせる。品物ごとの手持ちと種類ごとの上限のどちらかを超える部品は、
 * 後ろのものから外す(固定部品は触らない。配線はそのまま残す)。実験室は何もしない。自作の問題(T108)は種類の上限だけを見る。
 */
export function fitBoardToInventory(save: SaveData, stage: StageDef, board: BoardState): BoardState {
  if (stage.lab) return board; // 実験室は手持ちを使わない(T89)
  const free = isInventoryFree(stage);
  const byType: Partial<Record<PartType, number>> = {};
  const byItem: Record<ItemKey, number> = {};
  const parts = board.parts.filter((p) => {
    if (p.fixed) return true;
    const key = partItemKey(p);
    const t = byType[p.type] ?? 0;
    const k = byItem[key] ?? 0;
    if (t >= typeLimitOf(stage, p.type) || (!free && k >= ownedCount(save, key))) return false;
    byType[p.type] = t + 1;
    byItem[key] = k + 1;
    return true;
  });
  return parts.length === board.parts.length ? board : { ...board, parts };
}
