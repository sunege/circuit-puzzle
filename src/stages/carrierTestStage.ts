// テスト用の仮の面(T219)。キャリアのある面の判定・グラフ・音を確かめるためだけに使い、一覧には入れない(本物の面は T220〜)。
/** アンテナ(A 局 ±6 V・5 kHz・声 100 Hz)→ 4.7 kΩ → 2.2 mH の固定。想定解は 0.47 µF。 */
export function carrierTestRaw(): Record<string, unknown> {
  return {
    id: 999,
    title: '電波をつかまえる(仮)',
    goal: 'アンテナの A 局の電波をつかまえる',
    durationS: 0.03,
    dtS: 1e-6,
    judge: { type: 'envelope', tolerance: 0.05, fromS: 0.01 },
    probes: [{ kind: 'voltage', marker: 'OUT', label: 'OUT' }],
    hints: ['コイルとコンデンサを並べると、ある周波数で大きく揺れます。'],
    circuitName: '同調回路',
    sound: true,
    board: { cols: 11, rows: 9 },
    markers: [{ label: 'OUT', x: 5, y: 6 }],
    ground: { y: 8 },
    fixedParts: [
      { id: 'v1', type: 'acSource', x: 1, y: 6, rot: 90, params: { amplitude: 6, hz: 5000, mod: { depth: 0.5, hz: 100 } }, fixed: true },
      { id: 'r1', type: 'resistor', x: 1, y: 6, rot: 0, value: 4700, fixed: true },
      { id: 'l1', type: 'inductor', x: 3, y: 6, rot: 90, value: 2.2e-3, fixed: true },
    ],
    fixedWires: [{ id: 'fw1', from: { x: 3, y: 6 }, to: { x: 5, y: 6 }, fixed: true }],
    reference: { parts: [{ id: 'c1', type: 'capacitor', x: 5, y: 6, rot: 90, value: 0.47e-6 }], wires: [] },
  };
}
