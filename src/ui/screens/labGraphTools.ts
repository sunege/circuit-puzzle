// 実験室のグラフまわり(表示の状態・拡大の再計算・周波数特性・見出しのボタン)を組む(play.ts の行数のため分けた)。
import type { StageDef } from '../../stages/types';
import type { GraphMode } from '../labView';
import type { BoardState } from '../../board/model';
import { createLabHeadButtons } from './labHeadButtons';
import type { LabHeadButtons } from './labHeadButtons';
import { createLabRefine } from './labRefine';
import type { LabRefine } from './labRefine';
import { createLabScope } from './labScope';
import type { LabScope } from './labScope';
import { createLabSweep } from './labSweep';
import type { LabSweep } from './labSweep';
import type { ScopeLine } from '../graphScope';
import type { MeasureController } from './measureTypes';

export interface LabGraphToolsOptions {
  stage: StageDef;
  measure(): MeasureController;
  getPresent(): BoardState;
  getName(): string;
  toast(text: string): void;
  /** 盤にスピーカーがなくても OUT1 を鳴らすか(音の面の回路例を開いているとき。T243)。 */
  outSound?(): boolean;
  /** 開くときのグラフの種類(トレーサーのキットの回路例。T295)。 */
  initialMode?: GraphMode;
  /** 開くとき XY の「縦横をそろえる」をオンにするか(お絵かきのキットの回路例。T300)。 */
  initialSquare?: boolean;
  host(): HTMLElement;
  anchor(): HTMLElement;
  keepOpen(target: Node): boolean;
  graphBody: HTMLElement;
  graphSvg: SVGSVGElement;
  /** いまグラフに出ているオシロの線(自動測定の CH の列。T385)。 */
  scopeLines(): readonly ScopeLine[];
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
  const scope = createLabScope(refresh, stage.durationS, o.initialMode, o.initialSquare); // T125・T126
  const refine = createLabRefine({
    stage, getMeasurement: () => o.measure().last(), getPresent: o.getPresent, getView: scope.get,
    plotWidth: () => { const b = o.measure().geometry()?.box; return b ? b.x1 - b.x0 : 0; },
    onChange: refresh,
  }); // 拡大した区間の細かい計算(T129)
  const sweep = createLabSweep({ stage, getPresent: o.getPresent, getView: scope.get, onChange: refresh }); // 周波数特性(T131)
  csv = createLabHeadButtons(() => o.measure().last(), o.getName, o.toast, {
    scope, durationS: stage.durationS, host: o.host, anchor: o.anchor, keepOpen: o.keepOpen,
    graphBody: o.graphBody, graphSvg: o.graphSvg, mode: () => csv?.mode.get() ?? 'wave',
    playTime: () => o.measure().playback()?.t ?? null, geometry: () => o.measure().geometry(), refine, sweep, board: o.getPresent,
  }, o.outSound, stage.labAudio === true, o.scopeLines); // T95・T99・T126
  return { scope, refine, sweep, csv };
}
