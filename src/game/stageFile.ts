// 自作の問題のファイル(T108): `{ format: 'circuit-puzzle/stage', version: 1, stage }` の JSON と、URL 共有用の符号化。純粋ロジック。
import { checkCustomStage } from '../stages/custom';
import type { StageDef } from '../stages/types';
import { validateStage } from '../stages/validate';
import { compactJson, packShareText, unpackShareText } from './shareCodec';

export interface StageFile {
  format: 'circuit-puzzle/stage';
  version: 1;
  stage: StageDef;
}

const FORMAT = 'circuit-puzzle/stage';

/** ファイルの形にする。id は 0 にそろえる(遊ぶときに使う側でふる)。 */
export function toStageFile(stage: StageDef): StageFile {
  return { format: FORMAT, version: 1, stage: { ...stage, id: 0 } };
}

export function stringifyStageFile(file: StageFile): string {
  return JSON.stringify(file, null, 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** ファイルの文字を読む(形・custom の印・面の検証・想定解が合格すること)。壊れていれば日本語の理由。 */
export function parseStageFile(text: string): { file: StageFile } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: 'JSON として読めません(問題のファイルではありません)' };
  }
  if (!isObj(raw) || raw.format !== FORMAT) return { error: '自作の問題のファイルではありません(format が違います)' };
  if (raw.version !== 1) return { error: `対応していない版のファイルです(version ${String(raw.version)})` };
  if (!isObj(raw.stage)) return { error: '問題(stage)の形が正しくありません' };
  if (raw.stage.custom !== true) return { error: '自作の問題ではありません(custom の印がありません)' };
  let stage: StageDef;
  try {
    stage = validateStage({ ...raw.stage, id: 0 });
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  const problem = checkCustomStage(stage);
  if (problem) return { error: problem };
  return { file: { format: FORMAT, version: 1, stage } };
}

/** 共有の URL に入れる文字(deflate-raw + base64url。T96 と同じ符号化)。 */
export async function encodeStageShare(file: StageFile): Promise<string> {
  return packShareText(compactJson(stringifyStageFile(file)));
}

export async function decodeStageShare(text: string): Promise<{ file: StageFile } | { error: string }> {
  let json: string;
  try {
    json = await unpackShareText(text);
  } catch {
    return { error: 'URL の問題が壊れています(途中で切れたかもしれません)' };
  }
  return parseStageFile(json);
}

/** 文字列の FNV-1a(32 bit、UTF-8 のバイト列、16 進 8 桁)。 */
export function fnv1a32(text: string): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** 自作の問題の保存のキー: `stringifyStageFile(toStageFile(stage))` の FNV-1a。 */
export function customKeyOf(stage: StageDef): string {
  return fnv1a32(stringifyStageFile(toStageFile(stage)));
}

export const STAGE_HASH_KEY = 'stage';

/** 問題の共有の URL: 今のページの URL の `#stage=…`(T110)。 */
export function stageShareUrl(pageUrl: string, encoded: string): string {
  return `${pageUrl.split('#')[0]}#${STAGE_HASH_KEY}=${encoded}`;
}
