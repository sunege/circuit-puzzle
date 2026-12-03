// ショップの品物(T185)の純粋ロジック。部品の buy/sell とは別に、1 つずつ買い、買った値段で売り戻す。
import { GOODS, SELL_RATE } from './economy';
import type { GoodDef } from './economy';
import type { Look, SaveData } from './progress';

/** 見た目の品物の種類(盤の色・配線の色)。 */
export type LookKind = 'board' | 'wire';
const LOOK_KINDS: readonly LookKind[] = ['board', 'wire'];

export function goodOf(id: string): GoodDef | undefined {
  return GOODS.find((g) => g.id === id);
}

/** 買って持っているか(授業モードを見ない。売れるかの判定に使う)。 */
export function boughtGood(save: SaveData, id: string): boolean {
  return save.goods?.includes(id) ?? false;
}

/** 使えるか。買っているか、授業モードか全開放なら true。 */
export function ownsGood(save: SaveData, id: string): boolean {
  return save.classroom === true || save.debugUnlockAll === true ? goodOf(id) !== undefined : boughtGood(save, id);
}

/** 売るときに戻るコイン(買った値段。部品の SELL_RATE と同じ考え)。 */
export function goodSellPrice(good: GoodDef): number {
  return Math.floor(good.price * SELL_RATE);
}

export function buyGood(save: SaveData, id: string): SaveData {
  const good = goodOf(id);
  if (!good) throw new Error(`${id} は売っていません`);
  if (boughtGood(save, id)) throw new Error(`${good.name} はもう持っています`);
  if (save.coins < good.price) throw new Error(`コインが足りません(${good.price} 必要、持っているのは ${save.coins})`);
  return { ...save, coins: save.coins - good.price, goods: [...(save.goods ?? []), id] };
}

export function sellGood(save: SaveData, id: string): SaveData {
  const good = goodOf(id);
  if (!good || !boughtGood(save, id)) throw new Error(`${id} を持っていません`);
  const goods = (save.goods ?? []).filter((g) => g !== id);
  const next: SaveData = { ...save, coins: save.coins + goodSellPrice(good), goods };
  if (goods.length === 0) delete next.goods;
  return withLook(next, lookWithout(save.look, id));
}

/** 見た目を選ぶ。undefined で元に戻す。持っていない id・種類の違う id は例外。 */
export function setLook(save: SaveData, kind: LookKind, id: string | undefined): SaveData {
  if (id !== undefined) {
    const good = goodOf(id);
    if (!good || good.kind !== kind) throw new Error(`${id} は${kind === 'board' ? '盤の色' : '配線の色'}ではありません`);
    if (!ownsGood(save, id)) throw new Error(`${good.name} を持っていません`);
  }
  const look: Look = { ...save.look };
  if (id === undefined) delete look[kind];
  else look[kind] = id;
  return withLook(save, look);
}

/** 盤・配線とも元の見た目に戻す。 */
export function resetLook(save: SaveData): SaveData {
  return withLook(save, undefined);
}

/** 今当てる見た目。持っていない品物(授業モードを外した後など)は外す。 */
export function activeLook(save: SaveData): Look {
  const look: Look = {};
  for (const k of LOOK_KINDS) {
    const id = save.look?.[k];
    if (id !== undefined && ownsGood(save, id)) look[k] = id;
  }
  return look;
}

/** セーブの goods を読む。GOODS にない id と重複を捨てる。形違いなら空。 */
export function parseGoods(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw.filter((x): x is string => typeof x === 'string' && goodOf(x) !== undefined);
  return [...new Set(ids)];
}

/** セーブの look を読む。持っている品物で、種類が合うものだけ残す(goods・classroom を読んだ後の save で呼ぶ)。 */
export function parseLook(raw: unknown, save: SaveData): Look | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const look: Look = {};
  for (const k of LOOK_KINDS) {
    const id = obj[k];
    if (typeof id === 'string' && goodOf(id)?.kind === k && ownsGood(save, id)) look[k] = id;
  }
  return isEmptyLook(look) ? undefined : look;
}

function lookWithout(look: Look | undefined, id: string): Look | undefined {
  if (!look) return undefined;
  const next: Look = { ...look };
  for (const k of LOOK_KINDS) if (next[k] === id) delete next[k];
  return next;
}

function isEmptyLook(look: Look | undefined): boolean {
  return !look || (look.board === undefined && look.wire === undefined);
}

function withLook(save: SaveData, look: Look | undefined): SaveData {
  const next: SaveData = { ...save };
  if (isEmptyLook(look)) delete next.look;
  else next.look = look;
  return next;
}
