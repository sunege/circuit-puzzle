// セーブの読み書き。localStorage に触れる唯一の場所だが、ストレージは引数で受け取る。
import { CATALOG, PART_TYPES as CATALOG_PART_TYPES } from '../board/catalog';
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { normalizeWires, timingProblem } from '../board/model';
import type { BoardState, GridPoint, PartType, PlacedPart, Rot, SwitchTiming, Wire } from '../board/model';
import { readSourceParams } from '../sim/source';
import { readPenParams } from '../board/pen';
import { readTracerParams } from '../board/tracer';
import type { SourceParams } from '../sim/types';
import { INITIAL_INVENTORY, priceOf } from './economy';
import { INITIAL_KEYS, debutOfStage, withLabDefaults } from './stock';
import { parseLabSettings } from '../stages/lab';
import { cleanKeyList, RECENT_MAX } from './labExamplePins';
import { isLabExampleKey } from './labExamples';
import { parseCustomEntries } from './customStages';
import { parseDesk } from './deskSave';
import { parseGoods, parseLook } from './goods';
import { createInitialSave, type LabSave, type LabSlot, type SaveData, type StageProgress } from './progress';

export const SAVE_KEY = 'circuit-puzzle:save:v1';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

// 種類の一覧は catalog に合わせる(新しい素子を足したとき、その素子を含む盤面でセーブ全体が読めなくならないように。T44)
const PART_TYPES: readonly string[] = CATALOG_PART_TYPES;
const ROTS: readonly number[] = [0, 90, 180, 270];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isCount = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v >= 0;

class BadParams extends Error {}

/** 信号源の params。読めなければ null。 */
function readParams(v: unknown): SourceParams | null {
  try {
    return readSourceParams(v, 'params', () => {
      throw new BadParams();
    });
  } catch (e) {
    if (e instanceof BadParams) return null;
    throw e;
  }
}

function parsePoint(v: unknown): GridPoint | null {
  return isObj(v) && isNum(v.x) && isNum(v.y) ? { x: v.x, y: v.y } : null;
}

function parsePart(v: unknown): PlacedPart | null {
  if (!isObj(v)) return null;
  if (typeof v.id !== 'string' || typeof v.type !== 'string' || !PART_TYPES.includes(v.type)) return null;
  if (!isNum(v.x) || !isNum(v.y) || !isNum(v.rot) || !ROTS.includes(v.rot)) return null;
  const p: PlacedPart = { id: v.id, type: v.type as PartType, x: v.x, y: v.y, rot: v.rot as Rot };
  if (v.value !== undefined) {
    if (!isNum(v.value)) return null;
    p.value = v.value;
  }
  // 調整は adjustable の部品だけが持ち、0〜1(T45)
  const adjustable = CATALOG[p.type].adjustable;
  if (v.setting !== undefined || adjustable) {
    if (!adjustable || !isNum(v.setting) || v.setting < 0 || v.setting > 1) return null;
    p.setting = v.setting;
  }
  if (v.params !== undefined) {
    const params = readParams(v.params);
    if (!params) return null;
    p.params = params;
  }
  // カーブトレーサーの設定(T292)。トレーサーだけが持ち、壊れた欄は既定に直す
  if (v.tracer !== undefined && p.type === 'tracer') p.tracer = readTracerParams(v.tracer);
  if (v.pen !== undefined && p.type === 'pen') p.pen = readPenParams(v.pen); // お絵かきペン(T297)
  // タイミングは switch・spdt だけが持つ(T70)
  if (v.timing !== undefined) {
    if ((p.type !== 'switch' && p.type !== 'spdt') || timingProblem(v.timing) !== null) return null;
    const t = v.timing as SwitchTiming;
    p.timing = { start: t.start, flips: [...t.flips] };
  }
  if (v.fixed !== undefined) {
    if (typeof v.fixed !== 'boolean') return null;
    p.fixed = v.fixed;
  }
  return p;
}

function parseWire(v: unknown): Wire | null {
  if (!isObj(v) || typeof v.id !== 'string') return null;
  const from = parsePoint(v.from);
  const to = parsePoint(v.to);
  if (!from || !to) return null;
  return v.fixed === true ? { id: v.id, from, to, fixed: true } : { id: v.id, from, to };
}

/** 動かした OUT の位置(T87)。形が不正なら null(項目ごと捨てる)。 */
function parseMarkerMoves(v: unknown): Record<string, GridPoint> | null {
  if (!isObj(v)) return null;
  const out: Record<string, GridPoint> = {};
  for (const [label, raw] of Object.entries(v)) {
    const p = parsePoint(raw);
    if (!p || !Number.isInteger(p.x) || !Number.isInteger(p.y)) return null;
    out[label] = p;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** 消した測定点(T90)。文字列の配列でなければ null(項目ごと捨てる)。空の配列は有効。 */
function parseMarkerOff(v: unknown): string[] | null {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) return null;
  return [...new Set(v as string[])];
}

export function parseBoard(v: unknown): BoardState | null {
  if (!isObj(v) || !Array.isArray(v.parts) || !Array.isArray(v.wires)) return null;
  const parts: PlacedPart[] = [];
  for (const raw of v.parts) {
    const p = parsePart(raw);
    if (!p) return null;
    parts.push(p);
  }
  const wires: Wire[] = [];
  for (const raw of v.wires) {
    const w = parseWire(raw);
    if (!w) return null;
    if (!w.fixed) wires.push(w); // 固定の配線は読み込むときに捨て、ステージ側から付け直す(T74)
  }
  const board: BoardState = { parts, wires };
  const moves = v.markerMoves === undefined ? null : parseMarkerMoves(v.markerMoves);
  if (moves) board.markerMoves = moves;
  const off = v.markerOff === undefined ? null : parseMarkerOff(v.markerOff);
  if (off) board.markerOff = off;
  // 新品に交換した固定部品(故障の面。T104)。文字列の配列でなければ捨てる。空なら省く
  if (Array.isArray(v.repaired) && v.repaired.length > 0 && v.repaired.every((x) => typeof x === 'string')) board.repaired = [...new Set(v.repaired as string[])];
  if (typeof v.repairsUsed === 'number' && Number.isInteger(v.repairsUsed) && v.repairsUsed > 0) board.repairsUsed = v.repairsUsed;
  // 長さ 0・重複の配線は掃除して受け入れる(詰んだ盤面の救済)
  return normalizeWires(board);
}

function parseStage(v: unknown, keepBoard: boolean): StageProgress | null {
  if (!isObj(v) || typeof v.cleared !== 'boolean' || !isObj(v.stars)) return null;
  const { clear, precision, cost } = v.stars;
  if (typeof clear !== 'boolean' || typeof precision !== 'boolean' || typeof cost !== 'boolean') return null;
  const out: StageProgress = { cleared: v.cleared, stars: { clear, precision, cost } };
  // version 1・2 の盤面は座標が今の配置(13×13・GND レール)と合わないので捨てる(形は検証しない)
  if (keepBoard && v.lastBoard !== undefined) {
    const board = parseBoard(v.lastBoard);
    if (!board) return null;
    out.lastBoard = board;
  }
  return out;
}

/** 実験室の保存(T72)。盤面・信号源は、不正ならその項目だけ捨てる。空なら undefined。 */
function parseLab(v: unknown): LabSave | undefined {
  if (!isObj(v)) return undefined;
  const lab: LabSave = {};
  const board = v.board === undefined ? null : parseBoard(v.board);
  if (board) lab.board = board;
  const source = v.source === undefined ? null : readParams(v.source);
  if (source) lab.source = source;
  const settings = parseLabSettings(v.settings);
  if (settings) lab.settings = settings;
  const slots = parseLabSlots(v.slots);
  if (slots.length > 0) lab.slots = slots;
  if (typeof v.currentName === 'string' && v.currentName !== '') lab.currentName = v.currentName;
  if (typeof v.example === 'string' && isLabExampleKey(v.example)) lab.example = v.example;
  const favorites = cleanKeyList(v.favorites);
  if (favorites.length > 0) lab.favorites = favorites;
  const recent = cleanKeyList(v.recent, RECENT_MAX);
  if (recent.length > 0) lab.recent = recent;
  return lab.board || lab.source || lab.settings || lab.slots || lab.currentName || lab.example || lab.favorites || lab.recent ? lab : undefined;
}

/** 名前を付けた回路(T94)。壊れた項目・同じ名前の 2 つ目は捨てる。 */
function parseLabSlots(v: unknown): LabSlot[] {
  if (!Array.isArray(v)) return [];
  const out: LabSlot[] = [];
  for (const raw of v) {
    if (!isObj(raw) || typeof raw.name !== 'string' || raw.name === '' || raw.name.length > 60) continue;
    if (typeof raw.savedAt !== 'number' || !Number.isFinite(raw.savedAt)) continue;
    const settings = parseLabSettings(raw.settings);
    const board = parseBoard(raw.board);
    if (!settings || !board || out.some((s) => s.name === raw.name)) continue;
    out.push({ name: raw.name, savedAt: raw.savedAt, settings, board });
  }
  return out.slice(0, 30);
}

/** version 1〜3 の手持ち(種類ごと)を検証し、値段どおりのコインに換える。不正なら null。 */
function oldInventoryCoins(v: Obj): number | null {
  let coins = 0;
  for (const [k, n] of Object.entries(v)) {
    if (!PART_TYPES.includes(k) || !isCount(n)) return null;
    coins += (priceOf(k as PartType) ?? 0) * n;
  }
  return coins;
}

/** version 4 の手持ち(品物ごとの個数)を検証する。個数が不正なら null、正しくないキー・0 の項目は捨てる。 */
function parseInventory(v: Obj): Record<ItemKey, number> | null {
  const out: Record<ItemKey, number> = {};
  for (const [k, n] of Object.entries(v)) {
    if (!isCount(n)) return null;
    if (n > 0 && parseItemKey(k)) out[k] = n;
  }
  return out;
}

/** version 4 の品物ごとの個数から、手持ちの並び(初期の品物 → `CATALOG` の種類の順・値の小さい順)と、買った分のコインを求める。 */
function handFromInventory(inventory: Record<ItemKey, number>, debutsGranted: readonly number[]): { hand: ItemKey[]; refund: number } {
  const free: Record<ItemKey, number> = { ...INITIAL_INVENTORY };
  for (const id of debutsGranted) for (const [k, n] of Object.entries(debutOfStage(id))) free[k] = (free[k] ?? 0) + n;
  let refund = 0;
  for (const [k, n] of Object.entries(inventory)) {
    const type = parseItemKey(k)?.type;
    refund += Math.max(0, n - (free[k] ?? 0)) * (type ? (priceOf(type) ?? 0) : 0);
  }
  const rest = Object.keys(inventory)
    .filter((k) => !INITIAL_KEYS.includes(k))
    .sort((a, b) => {
      const ia = parseItemKey(a);
      const ib = parseItemKey(b);
      const ta = PART_TYPES.indexOf(ia?.type ?? '');
      const tb = PART_TYPES.indexOf(ib?.type ?? '');
      return ta - tb || (ia?.value ?? 0) - (ib?.value ?? 0);
    });
  return { hand: [...INITIAL_KEYS.filter((k) => k in inventory), ...rest], refund };
}

/** version 5 の手持ち(キーの配列)を検証する。正しいキーだけを重複なしで残す。配列でなければ null。 */
function parseHand(v: unknown): ItemKey[] | null {
  if (!Array.isArray(v)) return null;
  return [...new Set(v.filter((k): k is string => typeof k === 'string' && parseItemKey(k) !== null))];
}

/**
 * 形を検証して SaveData(version 6。version 5 の hand は favorites に移す)にする。不正なら null。
 * version 4 は、持っていた品物を全部手持ちに出し、買った分(持っていた数 − 初期と debut で無料でもらった数)を
 * 種類の値段でコインに戻す。version 1〜3 は、古い手持ちをすべて値段どおりコインに換え、手持ちは初期の品物、
 * debutsGranted は空にする(面に入り直すと debut を手持ちに足す)。version 1・2 の lastBoard は捨てる。
 */
export function parseSave(raw: unknown): SaveData | null {
  if (!isObj(raw) || ![1, 2, 3, 4, 5, 6].includes(raw.version as number) || !isCount(raw.coins)) return null;
  const old = raw.version === 1 || raw.version === 2 || raw.version === 3;
  // version 1・2 の盤面は座標が今の配置(13×13・GND レール)と合わないので捨てる
  const keepBoard = raw.version !== 1 && raw.version !== 2;
  if (!isObj(raw.stages) || !Array.isArray(raw.debutsGranted)) return null;
  const debutsGranted: number[] = [];
  for (const id of raw.debutsGranted) {
    if (!isCount(id)) return null;
    debutsGranted.push(id);
  }

  let coins = raw.coins;
  let favorites: ItemKey[];
  if (raw.version === 5 || raw.version === 6) {
    const parsed = parseHand(raw.version === 6 ? raw.favorites : raw.hand);
    if (!parsed) return null;
    favorites = parsed;
  } else {
    if (!isObj(raw.inventory)) return null;
    if (old) {
      const refund = oldInventoryCoins(raw.inventory);
      if (refund === null) return null;
      coins += refund;
      favorites = [...INITIAL_KEYS];
    } else {
      const inventory = parseInventory(raw.inventory);
      if (!inventory) return null;
      const moved = handFromInventory(inventory, debutsGranted);
      coins += moved.refund;
      favorites = moved.hand;
    }
  }
  const stages: Record<number, StageProgress> = {};
  for (const [k, s] of Object.entries(raw.stages)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1) return null;
    const stage = parseStage(s, keepBoard);
    if (!stage) return null;
    stages[id] = stage;
  }
  // 実験室の ★ がまだないセーブは、今の ★ に初期値を一度だけ足して作る
  const labFavorites = parseHand(raw.labFavorites) ?? withLabDefaults(favorites);
  const save: SaveData = { version: 6, coins, favorites, labFavorites, stages, debutsGranted: old ? [] : debutsGranted };
  const lab = parseLab(raw.lab);
  if (lab) save.lab = lab;
  if (raw.debugUnlockAll === true) save.debugUnlockAll = true;
  const custom = parseCustomEntries(raw.custom); // 自作の問題(T108)
  if (custom.length > 0) save.custom = custom;
  if (Array.isArray(raw.learned) && raw.learned.every((x) => typeof x === 'string' && x !== '')) {
    const learned = [...new Set(raw.learned as string[])];
    if (learned.length > 0) save.learned = learned;
  }
  const goods = parseGoods(raw.goods); // ショップの品物(T185)
  if (goods.length > 0) save.goods = goods;
  const look = parseLook(raw.look, save); // goods の後に読む
  if (look) save.look = look;
  if (raw.introSeen === true) save.introSeen = true; // はじめての案内(T279)
  const desk = parseDesk(raw.desk); // 動く机の飾り(T301)
  if (desk) save.desk = desk;
  return save;
}

/** 読み込む。ない・壊れている・形が違うときは初期データ(例外は投げない)。 */
export function loadSave(storage: KeyValueStorage): SaveData {
  try {
    const text = storage.getItem(SAVE_KEY);
    if (text === null) return createInitialSave();
    return parseSave(JSON.parse(text)) ?? createInitialSave();
  } catch {
    return createInitialSave();
  }
}

export function writeSave(storage: KeyValueStorage, save: SaveData): void {
  storage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function exportSave(save: SaveData): string {
  return JSON.stringify(save);
}

/** 書き出した文字列を検証して読み込む。不正なら Error。 */
export function importSave(text: string): SaveData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('セーブデータを読み込めません(JSON が壊れています)');
  }
  const save = parseSave(raw);
  if (!save) throw new Error('セーブデータの形が正しくありません');
  return save;
}
