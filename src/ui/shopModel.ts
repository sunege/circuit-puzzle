// 値の格子で使う、DOM に触れない計算(T33)。桁のタブ・その面で使える値か。
import { CATALOG } from '../board/catalog';
import { LAB_CAPACITOR_VALUES } from '../board/eseries';
import { hasItemValue } from '../board/items';
import type { PartType, ValuedType } from '../board/model';
import { typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';

/** 桁のタブ 1 つ。 */
export interface DecadeTab {
  label: string;
  values: readonly number[];
}

/** 種類の値の候補を、桁のタブに分ける。抵抗は 24 個ずつ、コンデンサ・インダクタは 6 個ずつ、残りは最後のタブ。電池はタブ 1 つ。 */
export function decadeTabs(type: PartType, lab = false): DecadeTab[] {
  const values = lab && type === 'capacitor' ? LAB_CAPACITOR_VALUES : (CATALOG[type].candidates ?? []); // 実験室のコンデンサは 1 nF〜(T92)
  if (lab && type === 'capacitor') return chunk(values, 6, ['1 nF台', '10 nF台', '0.1 µF台', '1 µF台', '10 µF台', '100 µF台', '1000 µF']);
  if (type === 'resistor') return chunk(values, 24, ['10 Ω台', '100 Ω台', '1 kΩ台', '10 kΩ台', '100 kΩ台', '1 MΩ']);
  if (type === 'capacitor') return chunk(values, 6, ['0.1 µF台', '1 µF台', '10 µF台', '100 µF台', '1000 µF']);
  if (type === 'inductor') return chunk(values, 6, ['1 mH台', '10 mH台', '100 mH台', '1 H台', '10 H']);
  return values.length > 0 ? [{ label: '', values }] : [];
}

function chunk(values: readonly number[], size: number, labels: string[]): DecadeTab[] {
  return labels.map((label, i) => ({ label, values: values.slice(i * size, (i + 1) * size) })).filter((t) => t.values.length > 0);
}

/** その値が入っている桁のタブの番号(見つからなければ 0)。 */
export function decadeIndexOf(type: PartType, value: number, lab = false): number {
  const i = decadeTabs(type, lab).findIndex((t) => t.values.includes(value));
  return Math.max(0, i);
}

type StageUse = Pick<StageDef, 'limits' | 'allowedValues' | 'lab' | 'kit'>;

/**
 * その面でその品物を使えるか。種類の上限が 0 なら使えない。値を持つ品物は allowedValues があればそれに含まれるか。
 */
export function usableInStage(stage: StageUse, type: PartType, value: number | undefined): boolean {
  if (typeLimitOf(stage, type) <= 0) return false;
  if (value === undefined || !hasItemValue(type)) return true;
  const allowed = stage.allowedValues?.[type as ValuedType];
  return allowed === undefined || allowed.includes(value);
}
