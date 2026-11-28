import { MOS_GM, MOS_VTH, stampConductance, stampCurrent, stampVccs } from './stamps';
import type { StatefulModel } from './devices';
import type { ElementSpec, NodeId } from './types';

export type MosSpec = Extract<ElementSpec, { kind: 'nmos' | 'pmos' }>;
export type MosState = 'off' | 'sat' | 'lin';

/** N チャネルなら +1、P チャネルなら −1(電圧と電流の向きを全部逆にする) */
function sign(el: MosSpec): 1 | -1 {
  return el.kind === 'nmos' ? 1 : -1;
}

/** v_GS・v_DS(P は符号を反転した値)と、v_ov = v_GS − V_th */
function mosVoltages(el: MosSpec, v: (node: NodeId) => number): { vds: number; vov: number } {
  const s = sign(el);
  const vs = v(el.source);
  return { vds: s * (v(el.drain) - vs), vov: s * (v(el.gate) - vs) - MOS_VTH };
}

/** ドレインへ流れ込む電流(off 0、sat s·gm·v_ov、lin s·gm·v_DS) */
export function mosDrainCurrent(el: MosSpec, state: MosState, v: (node: NodeId) => number): number {
  if (state === 'off') return 0;
  const { vds, vov } = mosVoltages(el, v);
  return sign(el) * MOS_GM * (state === 'sat' ? vov : vds);
}

/**
 * FET(T101。N チャネル・P チャネル): off(何も書かない)・sat・lin の区分線形。ゲートに電流は流れない。
 * sat: ドレイン → ソースに gm·(v_GS − 2)(P は向きが逆)。lin: ドレイン–ソースに 1/gm = 1 Ω。
 * **nmos と pmos の両方にこの 1 つのオブジェクトを使う**(flip: 'one' はモデルごとに 1 個なので、
 * CMOS の N と P が同じ反復で同時に切り替わらない)。off への切り替えを先にする。初期は off。
 */
export const mosModel: StatefulModel<MosSpec, MosState> = {
  initial: 'off',
  flip: 'one',
  priority(_from, to) {
    return to === 'off' ? 0 : 1;
  },
  stamp(sys, el, state) {
    if (state === 'off') return;
    if (state === 'lin') {
      stampConductance(sys, el.drain, el.source, MOS_GM);
      return;
    }
    if (el.kind === 'nmos') {
      // ドレイン → ソースへ gm·(v_G − v_S) − gm·V_th
      stampVccs(sys, el.drain, el.source, el.gate, el.source, MOS_GM);
      stampCurrent(sys, el.source, el.drain, MOS_GM * MOS_VTH);
    } else {
      // ソース → ドレインへ gm·(v_S − v_G) − gm·V_th
      stampVccs(sys, el.source, el.drain, el.source, el.gate, MOS_GM);
      stampCurrent(sys, el.drain, el.source, MOS_GM * MOS_VTH);
    }
  },
  next(el, state, v) {
    const { vds, vov } = mosVoltages(el, v);
    if (vov <= 0) return 'off';
    if (state === 'off') return vds > vov ? 'sat' : 'lin';
    if (state === 'sat') return vds < vov ? 'lin' : 'sat';
    return vds > vov ? 'sat' : 'lin';
  },
  terminalCurrents: {
    suffixes: ['d'],
    of(el, state, v) {
      return [mosDrainCurrent(el, state, v)];
    },
  },
};
