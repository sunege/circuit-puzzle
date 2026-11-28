// URL の `#lab=…` / `#stage=…` を読む(T110)。純粋ロジック。
import type { LabFile } from './labFile';
import { LAB_HASH_KEY, decodeLabShare } from './labShare';
import { STAGE_HASH_KEY, decodeStageShare } from './stageFile';
import type { StageFile } from './stageFile';

export interface ShareHash {
  kind: 'lab' | 'stage';
  encoded: string;
}

/** ハッシュの中の共有の符号(なければ null)。`lab` を先に見る。 */
export function shareHashOf(hash: string): ShareHash | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  for (const [kind, key] of [['lab', LAB_HASH_KEY], ['stage', STAGE_HASH_KEY]] as const) {
    const v = params.get(key);
    if (v !== null && v !== '') return { kind, encoded: v };
  }
  return null;
}

export type DecodedShare = { kind: 'lab'; file: LabFile } | { kind: 'stage'; file: StageFile } | { error: string };

/** 符号を読む。壊れていれば日本語の理由。 */
export async function decodeShareHash(share: ShareHash): Promise<DecodedShare> {
  if (share.kind === 'lab') {
    const r = await decodeLabShare(share.encoded);
    return 'error' in r ? r : { kind: 'lab', file: r.file };
  }
  const r = await decodeStageShare(share.encoded);
  return 'error' in r ? r : { kind: 'stage', file: r.file };
}
