// 実験室の回路を URL で共有する(T96): JSON → deflate-raw → base64url。`#lab=<encoded>`。
import { parseLabFile, stringifyLabFile } from './labFile';
import type { LabFile } from './labFile';

export const LAB_HASH_KEY = 'lab';
/** これを超えたら「ファイルで配るほうが確実」と添える。 */
export const LAB_SHARE_LONG = 2000;

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(data as Uint8Array<ArrayBuffer>).catch(() => undefined);
  void writer.close().catch(() => undefined);
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('bad base64url');
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function encodeLabShare(file: LabFile): Promise<string> {
  const json = new TextEncoder().encode(stringifyLabFile({ ...file }).replace(/\s*\n\s*/g, ''));
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeLabShare(text: string): Promise<{ file: LabFile } | { error: string }> {
  let json: string;
  try {
    const bytes = await pipe(fromBase64Url(text.trim()), new DecompressionStream('deflate-raw'));
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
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
