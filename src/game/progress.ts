// 進行と経済の純粋ロジック。SaveData を受け取り、新しい SaveData を返す。
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { CATALOG, LAB_ONLY_TYPES, PART_TYPES } from '../board/catalog';
import type { BoardState, PartType } from '../board/model';
import type { SourceParams } from '../sim/types';
import { kitRemaining } from '../stages/kit';
import { isInventoryFree, typeLimitOf } from '../stages/types';
import { nextStageId, orderIndex, stageOrder, WORLDS, worldOf } from '../stages/worlds';
import type { WorldDef } from '../stages/worlds';
import type { StageDef } from '../stages/types';
import { DEFAULT_LAB_SETTINGS } from '../stages/lab';
import type { LabSettings } from '../stages/lab';
import { INITIAL_KEYS, addFavorite, isInStock, valueAllowed, withLabDefaults } from './stock';
import { KIT_PEN_ID, KIT_SYNTH_ID, KIT_TRACER_ID, PART_DEBUT_STAGE, REWARD_FIRST_CLEAR, REWARD_PER_STAR } from './economy';
import { ownsGood } from './goods';

export { debutStageOf, priceOf } from './economy';
export { addFavorite, fitBoardToStock, isFavorite, isInStock, stockKeys, toggleFavorite } from './stock';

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
  favorites?: string[]; // 回路例のお気に入りの鍵(入れた順。盤や設定を変えても消えない。省ける)
  recent?: string[]; // 最近開いた回路例の鍵(新しい順・5 つまで。省ける)
  example?: string; // 開いた回路例の鍵(`sample:<題>` / `stage:<id>`。T243。ほかの回路を開く・設定を変える・盤を空にすると消える)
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
  const before = save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const same = before.durationS === settings.durationS && before.cols === settings.cols && before.rows === settings.rows;
  const { example: _example, ...rest } = save.lab ?? {};
  return { ...save, lab: { ...(same ? save.lab : rest), settings } }; // 観測時間・盤の大きさが変わると回路例の札は外れる
}

export interface SaveData {
  version: 6;
  coins: number;
  favorites: ItemKey[]; // ★ お気に入り(付けた順・重複なし。数はない。パズル・自作の問題用)
  labFavorites: ItemKey[]; // 実験室の ★(favorites とは別の一覧。初期値は `LAB_DEFAULT_FAVORITES` を足したもの)
  stages: Record<number, StageProgress>;
  debutsGranted: number[]; // debut を支給済みの面 id
  lab?: LabSave; // 実験室の盤面と信号源(T72。省ける)
  debugUnlockAll?: true; // デバッグ用の全開放(T79。クリア・星・コインには触れない)
  custom?: CustomEntry[]; // 自作の問題(T108。読み込んだ順。省ける)
  learned?: string[]; // 修了した単元の id(T141。修了した順。省ける)
  goods?: string[]; // 買った品物の id(T185。買った順。省ける)
  look?: Look; // 使っている見た目の id(T185。なければ元の見た目)
  introSeen?: true; // はじめての案内を見た・とばした(T279。省ける)
  desk?: DeskSave; // 動く机の飾り(T301。省ける)
}

/** 動く机の飾りで保存するもの(T301): 音を消している・オシロのテニスの最長ラリー(T304)。 */
export interface DeskSave {
  muted?: true;
  tennisBest?: number;
}

/** 使っている見た目(T185)。盤の色・配線の色の品物の id。 */
export interface Look {
  board?: string;
  wire?: string;
}

export const NO_STARS: StageStars = { clear: false, precision: false, cost: false };

export function createInitialSave(): SaveData {
  return { version: 6, coins: 0, favorites: [...INITIAL_KEYS], labFavorites: withLabDefaults(INITIAL_KEYS), stages: {}, debutsGranted: [] };
}

/**
 * はじめての案内(T279)をホームを開いたときに自動で出すか。
 * 見たことがなく、遊んだ跡(クリアなどの stages・learned・lab)もないときだけ。
 */
export function shouldShowIntro(save: SaveData): boolean {
  if (save.introSeen) return false;
  return Object.keys(save.stages).length === 0 && !save.learned?.length && !save.lab;
}

export function isCleared(save: SaveData, stageId: number): boolean {
  return save.stages[stageId]?.cleared === true;
}

/** 実験室の盤面を保存する(`stages` には入れない)。盤面だけを書く(古い `lab.source` は消す)。 */
export function saveLabBoard(save: SaveData, board: BoardState): SaveData {
  const { source: _source, ...rest } = save.lab ?? {};
  if (board.parts.length === 0) delete rest.example; // 盤を全部消すと回路例の札は外れる
  return { ...save, lab: { ...rest, board } };
}

/**
 * 実験室のトレイに出す種類: 電池・実験室だけの種類と、置ける種類のすべて。`CATALOG` の順。
 * save を渡すと、鍵盤(T283)はシンセサイザーのキット(T286)、カーブトレーサー(T292)はそのキット(T295)、お絵かきペン(T297)はそのキット(T300)を持っている・全開放のときだけ入る。渡さないと全部。
 */
export function labUnlockedTypes(save?: SaveData): PartType[] {
  return PART_TYPES.filter((t) => (t === 'battery' || LAB_ONLY_TYPES.includes(t) || CATALOG[t].placeable) && !(t === 'keyboard' && save && !ownsGood(save, KIT_SYNTH_ID)) && !(t === 'tracer' && save && !ownsGood(save, KIT_TRACER_ID)) && !(t === 'pen' && save && !ownsGood(save, KIT_PEN_ID)));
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

/**
 * 一覧で目立たせる「つぎの面」(spec 3.73 の 3 節)。並びで一番後ろのクリア済みの面より後の、
 * 最初の「遊べて未クリア」の面。なければ先頭から見て最初のその面。それもなければ null。
 */
export function nextPick(save: SaveData, worlds: readonly WorldDef[] = WORLDS): number | null {
  const order = stageOrder(worlds);
  const open = (id: number): boolean => !isCleared(save, id) && canPlay(save, id, worlds);
  const last = order.reduce((m, id, i) => (isCleared(save, id) ? i : m), -1);
  return order.slice(last + 1).find(open) ?? order.find(open) ?? null;
}

/** 結果シートの「次へ」の行き先: 並びで次の面。最後の面・次の面がまだ遊べないときは null(T103)。 */
export function nextPlayableId(save: SaveData, stageId: number, worlds: readonly WorldDef[] = WORLDS): number | null {
  const next = nextStageId(stageId, worlds);
  return next !== null && canPlay(save, next, worlds) ? next : null;
}

/** 面に入る。初登場の品物があり、まだ支給していなければ、★ の末尾に足す(すでにあれば足さない)。 */
export function enterStage(save: SaveData, stage: StageDef): { save: SaveData; granted: Record<ItemKey, number> } {
  if (!stage.debut || save.debutsGranted.includes(stage.id)) return { save, granted: {} };
  let next: SaveData = { ...save, debutsGranted: [...save.debutsGranted, stage.id] };
  const granted: Record<ItemKey, number> = {};
  for (const [key, n] of Object.entries(stage.debut)) {
    if (n <= 0) continue;
    next = addFavorite(next, key);
    granted[key] = n;
  }
  return { save: next, granted };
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

type StageLimits = Pick<StageDef, 'limits' | 'allowedValues' | 'lab' | 'custom' | 'lesson' | 'kit'>;

/**
 * その品物を盤面にあと何個置けるか。在庫にない、または allowedValues にない値の品物は 0。
 * それ以外は 種類の上限 − 盤上のその種類の数(下限 0)。★ かどうかは見ない。固定部品は数えない。
 * 部品セットの面は、在庫も ★ も見ず、部品セットのその種類の数 − 盤上の同じ種類の数(下限 0。部品セットにない品物・値は 0)。
 * 実験室は、開放済みの種類(`labUnlockedTypes`)なら上限まで、そうでなければ 0。自作・単元の面は在庫も見ず、上限だけ。
 */
export function placeableItemCount(save: SaveData, stage: StageLimits, board: BoardState, key: ItemKey): number {
  if (stage.kit) return kitRemaining(stage.kit, board, key);
  const item = parseItemKey(key);
  if (!item || !valueAllowed(stage, item.type, item.value)) return 0;
  if (stage.lab && !labUnlockedTypes(save).includes(item.type)) return 0;
  if (!isInventoryFree(stage) && !isInStock(save, key)) return 0;
  const placed = board.parts.filter((p) => !p.fixed && p.type === item.type).length;
  return Math.max(0, typeLimitOf(stage, item.type) - placed);
}
