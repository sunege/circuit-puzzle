import type { PartType } from './model';

/**
 * 実験室のトレイの並び(種類のまとまりごと)。`PART_TYPES` と同じ種類を並べ替えたもの。
 * セーブの整列や回路例のチップの順は `PART_TYPES` のまま。
 */
export const LAB_TRAY_ORDER: readonly PartType[] = [
  // 電源
  'battery', 'acSource',
  // 抵抗・コンデンサ・コイル
  'resistor', 'capacitor', 'inductor', 'pot', 'varcap', 'transformer',
  // スイッチ
  'switch', 'spdt',
  // ダイオード
  'diode', 'led', 'zener',
  // 増幅
  'npn', 'pnp', 'nmos', 'pmos', 'opamp',
  // 論理・信号の加工
  'gateAnd', 'gateOr', 'gateNot', 'gateNand', 'gateNor', 'gateXor',
  'srLatch', 'dLatch', 'dFlipFlop', 'multiplier', 'delay',
  // 入力・出力・測定
  'keyboard', 'pen', 'speaker', 'ammeter', 'tracer',
];
