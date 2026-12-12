// 部品セットの面のテスト用の面(T258)。テストからだけ使う。
import { familyOf } from '../board/catalog';
import { parseItemKey, partItemKey } from '../board/items';
import { getStage } from './index';
import type { StageDef } from './types';
import { validateStage } from './validate';

/**
 * 面 54(id 54「2 段で大きく」)を部品セットの面にしたもの(想定解の種類・値 + 抵抗 1 kΩ・コンデンサ 1 µF)。
 * `extra`(品物のキー → 個数)は、その種類の count を足し、値のある品物は values に足す。
 */
export function kitStage54(extra: Record<string, number> = {}): StageDef {
  const raw = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
  delete raw.limits;
  delete raw.allowedValues;
  const kit: Record<string, { count: number; values?: number[]; types?: string[] }> = {};
  const add = (key: string, n: number): void => {
    const item = parseItemKey(key);
    if (!item) throw new Error(`kitStage54: 不正な品物 ${key}`);
    const family = familyOf(item.type);
    const e = (kit[family ?? item.type] ??= { count: 0 });
    e.count += n;
    if (family !== null && !(e.types ??= []).includes(item.type)) e.types.push(item.type); // まとまりの仲間は types へ(T267)
    if (item.value !== undefined && !(e.values ??= []).includes(item.value)) e.values.push(item.value);
  };
  for (const p of (raw.reference as StageDef['reference']).parts) add(partItemKey(p), 1);
  for (const [key, n] of Object.entries({ 'resistor:1000': 1, 'capacitor:0.000001': 1, ...extra })) add(key, n);
  raw.kit = kit;
  return validateStage(raw);
}

/**
 * 部品セットの面から `kit` を外した面(T259)。外すと自由な面になる。テストで「部品セットにない値・個数」を置いて確かめたいとき、
 * 想定解の評価だけを見たいときに使う。`extra` で `limits`・`allowedValues` などを足せる。
 */
export function withoutKit(stage: StageDef, extra: Partial<StageDef> = {}): StageDef {
  const { kit: _kit, ...rest } = stage;
  return { ...rest, ...extra };
}

/**
 * 面 56 の入力(2 Hz の正弦波)を 1 kHz の方形波にして、0.2 s を 10 µs 刻みで見る面(T307)。出力も 1 kHz で刻む。
 * `fast` なら `fastWave` を付ける。
 */
export function fastWaveStage(fast = true): StageDef {
  const base = getStage(56);
  const fixedParts = base.fixedParts.map((p) => (p.id === 'v1' ? { ...p, params: { amplitude: 3, hz: 1000, wave: 'square' as const } } : p));
  return validateStage({ ...structuredClone(base), durationS: 0.2, dtS: 1e-5, fixedParts, ...(fast ? { fastWave: true } : {}) });
}

/** T259〜T263 の前の面 の上限・許される値(面 id → `limits`・`allowedValues`)。 */
const LEGACY_LIMITS: Record<number, Pick<StageDef, 'limits' | 'allowedValues'>> = {
  1: { limits: { battery: 1 }, allowedValues: { battery: [1.5, 3, 5, 9] } },
  2: { limits: { resistor: 2 } },
  3: { limits: { resistor: 2 }, allowedValues: { resistor: [1800] } },
  4: { limits: { resistor: 4 } },
  5: { limits: { resistor: 3, switch: 1 } },
  6: { limits: { resistor: 2, capacitor: 1, switch: 1 } },
  7: { limits: { resistor: 2, capacitor: 1, spdt: 1 } },
  8: { limits: { diode: 1 } },
  9: { limits: { diode: 1, capacitor: 1 } },
  10: { limits: { diode: 4, capacitor: 2 } },
  11: { limits: { pot: 1 } },
  14: { limits: { varcap: 1 } },
  16: { limits: { inductor: 1, resistor: 1 } },
  21: { limits: { led: 1, resistor: 1 } },
  22: { limits: { zener: 1, resistor: 1 } },
  23: { limits: { npn: 1, resistor: 2 } },
  26: { limits: { opamp: 1, resistor: 2 } },
  31: { limits: { resistor: 1 } },
  32: { limits: { resistor: 1 } },
  33: { limits: { diode: 2 } },
  38: { limits: { switch: 2, resistor: 3 } },
  39: { limits: { spdt: 1, resistor: 1, capacitor: 1 } },
  // T263: 面 86〜112(id)の前の上限。id 91・97・104・111 は上限なし。
  86: { limits: { capacitor: 1 } },
  87: { limits: { varcap: 1 } },
  88: { limits: { diode: 1, capacitor: 1, resistor: 1 } },
  89: { limits: { varcap: 1, diode: 1, capacitor: 1, resistor: 1 } },
  90: { limits: { capacitor: 1, resistor: 3 } },
  92: { limits: { resistor: 1, capacitor: 1 } },
  93: { limits: { pot: 1 } },
  94: { limits: { opamp: 1, pot: 1 } },
  95: { limits: { resistor: 1, capacitor: 1 } },
  96: { limits: { capacitor: 1, pot: 1 } },
  98: { limits: { opamp: 1, nmos: 1, resistor: 2, capacitor: 1 } },
  99: { limits: { resistor: 2, capacitor: 1 } },
  100: { limits: { multiplier: 1, resistor: 1, capacitor: 1 } },
  101: { limits: { resistor: 1, capacitor: 1 } },
  102: { limits: { multiplier: 1, resistor: 2 } },
  103: { limits: { inductor: 1, capacitor: 1, resistor: 1 } },
  105: { limits: { opamp: 1, resistor: 2 } },
  106: { limits: { resistor: 1, diode: 2 } },
  107: { limits: { diode: 2 } },
  108: { limits: { resistor: 1, capacitor: 1 } },
  109: { limits: { delay: 1, resistor: 2 } },
  110: { limits: { delay: 1, resistor: 2 } },
  112: { limits: { nmos: 3, capacitor: 3, opamp: 3 } },
};

/**
 * 部品セットになる前(T259 の前)の上限・許される値の面。UI・在庫・上限の仕組みのテストの素材に使う。
 * 想定解・固定部品は今の面のまま(面 4・31・33 は想定解が変わっている)。
 */
export function legacyLimitStage(stage: StageDef): StageDef {
  return withoutKit(stage, LEGACY_LIMITS[stage.id] ?? {});
}
