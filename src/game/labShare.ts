// 実験室の回路を URL で共有する(T96): JSON → deflate-raw → base64url。`#lab=<encoded>`。
import { parseLabFile, stringifyLabFile } from './labFile';
import type { LabFile } from './labFile';
import { compactJson, packShareText, unpackShareText } from './shareCodec';

export const LAB_HASH_KEY = 'lab';
/** これを超えたら「ファイルで配るほうが確実」と添える。 */
export const LAB_SHARE_LONG = 2000;

export async function encodeLabShare(file: LabFile): Promise<string> {
  return packShareText(compactJson(stringifyLabFile({ ...file })));
}

export async function decodeLabShare(text: string): Promise<{ file: LabFile } | { error: string }> {
  let json: string;
  try {
    json = await unpackShareText(text);
  } catch {
    return { error: 'URL の回路が壊れています(途中で切れたかもしれません)' };
  }
  return parseLabFile(json);
}

/** `#lab=…` の中身(なければ null)。 */
export function labHashOf(hash: string): string | null {
  const v = new URLSearchParams(hash.replace(/^#/, '')).get(LAB_HASH_KEY);
  return v === null || v === '' ? null : v;
}

/** 共有の URL: 今のページの URL の `#lab=…`。 */
export function labShareUrl(pageUrl: string, encoded: string): string {
  return `${pageUrl.split('#')[0]}#${LAB_HASH_KEY}=${encoded}`;
}
