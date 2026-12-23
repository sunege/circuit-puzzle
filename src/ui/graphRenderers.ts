// グラフの種類 → 描く関数(measureController が使う)。
import { renderGraph } from './graph';
import type { GraphGeometry, GraphInput } from './graph';
import { renderBodeGraph } from './graphBode';
import { renderIvGraph } from './graphIv';
import { renderLaneGraph } from './graphLanes';
import { renderSpectrumGraph } from './graphSpectrum';
import { renderTimingGraph } from './graphTiming';
import { renderXyGraph } from './graphXy';
import { canLanes } from './laneModel';

/** 波形のグラフ。測定点が 3 つ以上の波形の面は OUT ごとの段に分ける(T377)。 */
export const renderWaveGraph = (svg: SVGSVGElement, input: GraphInput): GraphGeometry => (canLanes(input.stage) ? renderLaneGraph : renderGraph)(svg, input);

export const RENDERERS = { wave: renderWaveGraph, xy: renderXyGraph, iv: renderIvGraph, spectrum: renderSpectrumGraph, bode: renderBodeGraph, timing: renderTimingGraph } as const;
