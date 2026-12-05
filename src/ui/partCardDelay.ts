// 遅延の IC の部品カード(T247)。
import type { PartCard } from './partCards';

export const DELAY_CARD: PartCard = {
  lead: '入ってきた電圧を、決めた時間だけ遅らせて出す IC(OUT = 少し前の IN)。',
  points: [
    '元の音と混ぜると、少し遅れて同じ音が聞こえる(エコー)。',
    '出力を少し戻すと、エコーがくり返す。長さの違う遅延をいくつも戻すと、響き(リバーブ)になる。',
    '本物では、バケツリレーのように電荷を順に送る IC(BBD)を使う。',
  ],
  demo: {
    // 信号源 = はじいた音(1 V・440 Hz)。OUT は 0.2 s 遅れて同じ形が出る(薄い線が元の音)
    netlist: {
      nodeCount: 4,
      elements: [
        { kind: 'acSource', id: 'S', pos: 1, neg: 0, amplitude: 1, hz: 440, wave: 'pluck' },
        { kind: 'delay', id: 'D', inp: 1, out: 2, seconds: 0.2 },
        { kind: 'resistor', id: 'R', a: 2, b: 0, ohms: 1000 },
      ],
    },
    durationS: 0.5,
    dt: 1e-4,
    probe: { kind: 'voltage', node: 2 },
    ref: { kind: 'voltage', node: 1 },
    caption: 'はじいた音(薄い線)と、0.2 s 遅れて出る同じ形(OUT)',
  },
};
