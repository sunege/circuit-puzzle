// 実験室の回路例の探す・絞る(T244): 文字・部品・音で絞る純粋ロジック。
import { PART_TYPES } from '../board/catalog';
import type { PartType } from '../board/model';
import { allStages } from '../stages';
import { labExampleParts } from './labExamples';
import type { LabExampleGroup, LabExampleItem } from './labExamples';

export interface ExampleQuery {
  /** 名前・面番号に部分一致する文字。 */
  text: string;
  /** 選んだ種類をすべて使う回路だけ。 */
  parts: readonly PartType[];
  /** 音の面だけ。 */
  sound: boolean;
}

export const NO_QUERY: ExampleQuery = { text: '', parts: [], sound: false };

/** 何か絞っているか。 */
export function isFiltering(q: ExampleQuery): boolean {
  return q.text.trim() !== '' || q.parts.length > 0 || q.sound;
}

/** 比べるための形: 全角半角をそろえ(NFKC)、小文字にし、空白を除く。 */
export function normalizeText(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

const titleOf = (stageId: number): string => allStages().find((s) => s.id === stageId)?.title ?? '';

function matchesText(item: LabExampleItem, text: string): boolean {
  const q = normalizeText(text);
  if (q === '') return true;
  const names = [item.name];
  if (item.open && item.stageId !== undefined) names.push(titleOf(item.stageId)); // 開けるカードは題名でも探せる
  if (names.some((n) => normalizeText(n).includes(q))) return true;
  if (item.no === null) return false;
  const m = /^(?:ステージ|面)?\s*(\d+)$/.exec(q);
  return m !== null && String(item.no).startsWith(String(Number(m[1])));
}

/** 絞り込み。部品・音は開けないカードにも当てる(面の定義から決まる)が、見本は合うものだけ残る。 */
export function filterExamples(items: readonly LabExampleItem[], query: ExampleQuery): LabExampleItem[] {
  return items.filter((item) => {
    if (query.sound && !item.sound) return false;
    if (query.parts.length > 0) {
      const used = labExampleParts(item.key);
      if (!query.parts.every((t) => used.includes(t))) return false;
    }
    return matchesText(item, query.text);
  });
}

/** 欄ごとに絞り、0 件の欄は出さない。 */
export function filterGroups(groups: readonly LabExampleGroup[], query: ExampleQuery): LabExampleGroup[] {
  if (!isFiltering(query)) return [...groups];
  return groups.map((g) => ({ ...g, items: filterExamples(g.items, query) })).filter((g) => g.items.length > 0);
}

/** 回路例に出てくる部品の種類の和(絞るチップの並び。`PART_TYPES` の順)。 */
export function usedPartTypes(groups: readonly LabExampleGroup[]): PartType[] {
  const seen = new Set<PartType>();
  for (const g of groups) for (const i of g.items) for (const t of labExampleParts(i.key)) seen.add(t);
  return PART_TYPES.filter((t) => seen.has(t));
}
