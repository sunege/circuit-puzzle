import { boardToNetlist } from '../../board/netlist';
import { potentialRange } from '../../board/potential';
import { netlistContextOf, withStageFixtures } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { stageMarkers } from '../../stages/types';
import { withoutBlackBox } from '../../stages/blackBox';
import { createChargeLayer } from '../board/chargeLayer';
import { createCurrentLabels } from '../board/currentLabels';
import type { FlowSource } from '../board/flowModel';
import { boardRect } from '../board/labels';
import type { PlaybackView } from '../playback';
import { createPotentialLayer } from '../board/potentialLayer';
import { createPotentialLegend } from '../board/potentialLegend';
import type { Measurement } from '../measure';

/** 再生の間の盤の重ね描き: 電位の色(層と凡例。T85)・コンデンサの電荷の ± と、一時停止の間の電流の札(T86)。測定ごとに begin、時刻・段階の通知で setView、再生の行を閉じる・古くなるで stop。 */
export interface PotentialController {
  /** 測定した盤面で層と凡例を作る。issues・ショートのときは何も出さない。source は電流の札の元(なければ札は出ない)。 */
  begin(m: Measurement, source: FlowSource | null): void;
  /** 再生の段階と時刻。電位の色は時刻に合わせ、電流の札は `paused` の間だけ出す。 */
  setView(view: PlaybackView): void;
  reattach(): void;
  stop(): void;
  destroy(): void;
}

export function createPotentialController(stage: StageDef, boardSvg: SVGSVGElement): PotentialController {
  const layer = createPotentialLayer(boardSvg);
  const charge = createChargeLayer(boardSvg);
  const legend = createPotentialLegend(boardSvg.parentElement ?? document.body);
  const labels = createCurrentLabels(boardSvg, boardRect(stage.board.cols, stage.board.rows));
  const stop = (): void => {
    layer.stop();
    charge.stop();
    labels.stop();
    legend.hide();
  };
  return {
    begin(m, source) {
      stop();
      const { sim, issues } = m.evaluation;
      if (issues.length > 0 || !sim || sim.short) return;
      const full = withStageFixtures(stage, m.board);
      if (source) labels.show(source, full, stageMarkers(stage, full));
      const { netlist } = boardToNetlist(full, netlistContextOf(stage, full));
      const range = potentialRange(sim, netlist);
      layer.show(withoutBlackBox(full), m.evaluation, netlist, range); // ブラックボックスの中は塗らない(T106)
      charge.show(withoutBlackBox(full), sim, netlist);
      legend.show(range);
    },
    setView(view) {
      layer.setTime(view.t);
      charge.setTime(view.t);
      labels.setView(view);
    },
    reattach() {
      layer.reattach();
      charge.reattach();
      labels.reattach();
    },
    stop,
    destroy: () => {
      layer.destroy();
      charge.stop();
      legend.destroy();
      labels.destroy();
    },
  };
}
