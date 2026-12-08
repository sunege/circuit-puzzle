// 部品セットの面のテスト用の面(T258)。テストからだけ使う。
import { partItemKey } from '../board/items';
import { getStage } from './index';
import type { StageDef } from './types';
import { validateStage } from './validate';

/** 面 54(id 54「2 段で大きく」)を部品セットの面にしたもの(想定解の品物 + 抵抗 1 kΩ・コンデンサ 1 µF)。 */
export function kitStage54(extra: Record<string, number> = {}): StageDef {
  const raw = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
  delete raw.limits;
  delete raw.allowedValues;
  const kit: Record<string, number> = {};
  for (const p of (raw.reference as StageDef['reference']).parts) kit[partItemKey(p)] = (kit[partItemKey(p)] ?? 0) + 1;
  raw.kit = { ...kit, 'resistor:1000': 1, 'capacitor:0.000001': 1, ...extra };
  return validateStage(raw);
}
