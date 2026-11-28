// URL で共有するための符号化(T96 で実験室用に作り、T108 で自作の問題と共通にした): 文字列 → deflate-raw → base64url。純粋ロジック。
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

/** 文字列(JSON)を deflate-raw で縮めて base64url にする。 */
export async function packShareText(text: string): Promise<string> {
  return toBase64Url(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));
}

/** packShareText の逆。壊れていれば例外(呼ぶ側で日本語の理由にする)。 */
export async function unpackShareText(encoded: string): Promise<string> {
  const bytes = await pipe(fromBase64Url(encoded.trim()), new DecompressionStream('deflate-raw'));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** 字下げつきの JSON を 1 行に詰める(URL を短くする)。 */
export function compactJson(text: string): string {
  return text.replace(/\s*\n\s*/g, '');
}
