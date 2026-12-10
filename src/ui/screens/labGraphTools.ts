// 実験室のグラフまわり(表示の状態・拡大の再計算・周波数特性・見出しのボタン)を組む(play.ts の行数のため分けた)。
import type { StageDef } from '../../stages/types';
import type { BoardState } from '../../board/model';
import { createLabHeadButtons } from './labHeadButtons';
import type { LabHeadButtons } from './labHeadButtons';
import { createLabRefine } from './labRefine';
import type { LabRefine } from './labRefine';
import { createLabScope } from './labScope';
import type { LabScope } from './labScope';
import { createLabSweep } from './labSweep';
import type { LabSweep } from './labSweep';
import type { MeasureController } from './measureTypes';
import { createLiveTrialButton } from '../live/liveTrialButton';
import { debugEnabled } from './debugSection';

export interface LabGraphToolsOptions {
  stage: StageDef;
  measure(): MeasureController;
  getPresent(): BoardState;
  getName(): string;
  toast(text: string): void;
  /** ストアが変わったとき(盤の変更をその場で鳴らす計算へ渡す。T284)。解除を返す */
  subscribe(fn: () => void): () => void;
  /** 盤にスピーカーがなくても OUT1 を鳴らすか(音の面の回路例を開いているとき。T243)。 */
  outSound?(): boolean;
  host(): HTMLElement;
  anchor(): HTMLElement;
  keepOpen(target: Node): boolean;
  graphBody: HTMLElement;
  graphSvg: SVGSVGElement;
}

export interface LabGraphTools {
  scope: LabScope;
  refine: LabRefine;
  sweep: LabSweep;
  csv: LabHeadButtons;
}

export function createLabGraphTools(o: LabGraphToolsOptions): LabGraphTools {
  const { stage } = o;
  let csv: LabHeadButtons | undefined;
  const refresh = (): void => (o.measure().refresh(), csv?.syncView());
  const scope = createLabScope(refresh, stage.durationS); // T125・T126
  const refine = createLabRefine({
    stage, getMeasurement: () => o.measure().last(), getPresent: o.getPresent, getView: scope.get,
    plotWidth: () => { const b = o.measure().geometry()?.box; return b ? b.x1 - b.x0 : 0; },
    onChange: refresh,
  }); // 拡大した区間の細かい計算(T129)
  const sweep = createLabSweep({ stage, getPresent: o.getPresent, getView: scope.get, onChange: refresh }); // 周波数特性(T131)
  csv = createLabHeadButtons(() => o.measure().last(), o.getName, o.toast, {
    scope, durationS: stage.durationS, host: o.host, anchor: o.anchor, keepOpen: o.keepOpen,
    graphBody: o.graphBody, graphSvg: o.graphSvg, mode: () => csv?.mode.get() ?? 'wave',
    playTime: () => o.measure().playback()?.t ?? null, geometry: () => o.measure().geometry(), refine, sweep,
  }, o.outSound, stage.labAudio === true, createLiveTrialButton({ stage, getBoard: o.getPresent, toast: o.toast, subscribe: o.subscribe, enabled: debugEnabled(location.search, import.meta.env.DEV) })); // T95・T99・T126・T284
  return { scope, refine, sweep, csv };
}
