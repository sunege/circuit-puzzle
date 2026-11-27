import { boardToNetlist } from '../../board/netlist';
import { potentialRange } from '../../board/potential';
import { netlistContextOf, withStageFixtures } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { createPotentialLayer } from '../board/potentialLayer';
import { createPotentialLegend } from '../board/potentialLegend';
import type { Measurement } from '../measure';

/** 再生の間の電位の色(層と凡例。T85)。測定ごとに begin、時刻の通知で setTime、再生の行を閉じる・古くなるで stop。 */
export interface PotentialController {
  /** 測定した盤面で層と凡例を作る。issues・ショートのときは何も出さない。 */
  begin(m: Measurement): void;
  setTime(t: number): void;
  reattach(): void;
  stop(): void;
  destroy(): void;
}

export function createPotentialController(stage: StageDef, boardSvg: SVGSVGElement): PotentialController {
  const layer = createPotentialLayer(boardSvg);
  const legend = createPotentialLegend(boardSvg.parentElement ?? document.body);
  const stop = (): void => {
    layer.stop();
    legend.hide();
  };
  return {
    begin(m) {
      stop();
      const { sim, issues } = m.evaluation;
      if (issues.length > 0 || !sim || sim.short) return;
      const full = withStageFixtures(stage, m.board);
      const { netlist } = boardToNetlist(full, netlistContextOf(stage));
      const range = potentialRange(sim);
      layer.show(full, m.evaluation, netlist, range);
      legend.show(range);
    },
    setTime: (t) => layer.setTime(t),
    reattach: () => layer.reattach(),
    stop,
    destroy: () => {
      layer.destroy();
      legend.destroy();
    },
  };
}
