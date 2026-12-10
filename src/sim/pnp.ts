import { DIODE_ON_OHMS, DIODE_VF, NPN_BETA, NPN_SAT_OHMS, NPN_VCE_SAT, stampCurrent, stampDrop, stampVccs } from './stamps';
import type { StatefulModel } from './devices';
import type { ElementSpec, NodeId } from './types';

type PnpSpec = Extract<ElementSpec, { kind: 'pnp' }>;
export type PnpState = 'cutoff' | 'active' | 'saturation';

/** PNP のベース電流・コレクタ電流(どちらも端子から**流れ出る**向き。NPN の流れ込む向きと鏡写し)。 */
function pnpOutCurrents(el: PnpSpec, state: PnpState, v: (node: NodeId) => number): { ib: number; ic: number } {
  if (state === 'cutoff') return { ib: 0, ic: 0 };
  const ve = v(el.emitter);
  const ib = (ve - v(el.base) - DIODE_VF) / DIODE_ON_OHMS;
  const ic = state === 'active' ? NPN_BETA * ib : (ve - v(el.collector) - NPN_VCE_SAT) / NPN_SAT_OHMS;
  return { ib, ic };
}

/**
 * トランジスタ PNP(T100): NPN の電圧と電流の向きを全部逆にしたもの。
 * 能動: E–B は 0.7 V + 10 Ω、E → C に β·(v_EB − 0.7)/10 の電圧制御電流源。飽和: E–B は同じ、E–C は 0.2 V + 1 Ω。
 * 定数・切り替えの規則・flip: 'one'・遮断を先は NPN と同じ。NPN とは別のオブジェクトだが group: 'bjt' で 1 個ずつは一緒に数える。
 * 遮断から能動へ移るとき、このステップで能動を 2 回通っていたら飽和へ移す(NPN と同じ)。
 */
export const pnpModel: StatefulModel<PnpSpec, PnpState> = {
  initial: 'cutoff',
  flip: 'one',
  group: 'bjt',
  priority(_from, to) {
    return to === 'cutoff' ? 0 : 1;
  },
  stamp(sys, el, state) {
    if (state === 'cutoff') return;
    stampDrop(sys, el.emitter, el.base, DIODE_VF, DIODE_ON_OHMS);
    if (state === 'active') {
      // E → C へ (β/10)·(v_E − v_B) − β·0.07
      const gm = NPN_BETA / DIODE_ON_OHMS;
      stampVccs(sys, el.emitter, el.collector, el.emitter, el.base, gm);
      stampCurrent(sys, el.collector, el.emitter, gm * DIODE_VF);
    } else {
      stampDrop(sys, el.emitter, el.collector, NPN_VCE_SAT, NPN_SAT_OHMS);
    }
  },
  next(el, state, v, history) {
    const veb = v(el.emitter) - v(el.base);
    if (state === 'cutoff') {
      if (veb <= DIODE_VF) return 'cutoff';
      return history.filter((h) => h === 'active').length >= 2 ? 'saturation' : 'active';
    }
    const { ib, ic } = pnpOutCurrents(el, state, v);
    if (ib < 0) return 'cutoff';
    if (state === 'active') return v(el.emitter) - v(el.collector) < NPN_VCE_SAT ? 'saturation' : 'active';
    return ic > NPN_BETA * ib ? 'active' : 'saturation';
  },
  // 記録はコレクタ・ベースへ流れ込む向き(NPN と同じ約束)。PNP が導通していれば負
  terminalCurrents: {
    suffixes: ['c', 'b'],
    of(el, state, v) {
      const { ib, ic } = pnpOutCurrents(el, state, v);
      return [0 - ic, 0 - ib]; // 0 - 0 は +0(遮断で -0 にしない)
    },
  },
};
