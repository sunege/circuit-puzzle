// 鍵盤の部品カード(T283)。
import type { PartCard } from './partCards';

export const KEYBOARD_CARD: PartCard = {
  lead: '押した鍵の高さの波(音)と、押している間 9 V になる電圧(ゲート)を出す。',
  points: [
    'ゲートでコンデンサを充電すると、音量の形(エンベロープ)になる。',
    '乗算器で音に掛けると、押した間だけ鳴るシンセになる。',
    '実験室では、画面の鍵盤やパソコンのキーで弾ける。',
  ],
  demo: {
    // のこぎり波 440 Hz(押す音)と、ゲートを 10 kΩ → 4.7 µF に通した電圧(0.3 s まで上がって下がる)
    netlist: {
      nodeCount: 4,
      elements: [
        {
          kind: 'keyboard',
          id: 'K',
          out: 1,
          gate: 2,
          com: 0,
          wave: 'saw',
          amplitude: 5,
          hz: 440,
          notes: [
            { t: 0, hz: 440 },
            { t: 0.3, hz: null },
          ],
        },
        { kind: 'resistor', id: 'R', a: 2, b: 3, ohms: 10000 },
        { kind: 'capacitor', id: 'C', a: 3, b: 0, farads: 4.7e-6 },
        { kind: 'resistor', id: 'L', a: 1, b: 0, ohms: 1000 },
      ],
    },
    durationS: 0.5,
    dt: 1e-4,
    probe: { kind: 'voltage', node: 3 },
    ref: { kind: 'voltage', node: 1 },
    caption: '押している間(0.3 s)に充電されるコンデンサの電圧(濃い線)と、のこぎり波の音(薄い線)',
  },
};
