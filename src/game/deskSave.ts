// 動く机の飾りの保存(T301、純粋)。音を消しているか・テニスの最長ラリーだけを保存する。
import type { DeskSave, SaveData } from './progress';

/** セーブの desk を読む。形が違えば捨てる(欄ごと: muted は true だけ、tennisBest は 0 以上の整数だけ残す)。何も残らなければ undefined。 */
export function parseDesk(raw: unknown): DeskSave | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const desk: DeskSave = {};
  if (obj.muted === true) desk.muted = true;
  const best = obj.tennisBest;
  if (typeof best === 'number' && Number.isInteger(best) && best >= 0) desk.tennisBest = best;
  return desk.muted === undefined && desk.tennisBest === undefined ? undefined : desk;
}

/** 効果音を消しているか。 */
export function isDeskMuted(save: SaveData): boolean {
  return save.desk?.muted === true;
}

/** 効果音を消す・戻す(変わらなければ同じ save を返す。欄が空になったら desk ごと省く)。 */
export function setDeskMuted(save: SaveData, muted: boolean): SaveData {
  if (isDeskMuted(save) === muted) return save;
  const { muted: _was, ...rest } = save.desk ?? {};
  const desk: DeskSave = muted ? { ...rest, muted: true } : rest;
  const { desk: _old, ...others } = save;
  return Object.keys(desk).length === 0 ? others : { ...others, desk };
}

/** テニスの最長ラリーを保存する(今までより長いときだけ。T304 が使う)。 */
export function recordTennisBest(save: SaveData, rally: number): SaveData {
  if (!Number.isInteger(rally) || rally <= (save.desk?.tennisBest ?? 0)) return save;
  return { ...save, desk: { ...save.desk, tennisBest: rally } };
}
