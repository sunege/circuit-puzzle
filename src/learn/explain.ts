// 【見本】クリアしたステージの解説(想定解の考え方と組み方のカード)。図は「学ぶ」のものを使う。
import { getStage } from '../stages';
import type { Marker } from '../board/model';
import type { StageDef } from '../stages/types';
import type { CircuitFigure, LessonBlock, WaveFigure } from './types';
import stage124 from './explain/stage124.json';

export interface ExplainCard {
  title: string;
  figure?: CircuitFigure | WaveFigure;
  /** ボタンで切り替えて見比べる図(最初の 1 つから出す)。 */
  compare?: { label: string; figure: CircuitFigure | WaveFigure; note: string }[];
  body: LessonBlock[];
}

export interface ExplainDef {
  stage: number;
  /** 結果シートの回路名の下に出す 1 文。 */
  summary: string;
  /** 図だけに足す点の名前(「入力」など)。 */
  points?: Marker[];
  cards: ExplainCard[];
}

// 見本なので検証はまだない(本番は単元と同じく、読み込むときに検証する)
const EXPLAINS: readonly ExplainDef[] = [stage124 as ExplainDef];

export function explainOf(stageId: number): ExplainDef | undefined {
  return EXPLAINS.find((e) => e.stage === stageId);
}

const figureStages = new Map<number, StageDef>();

/** 解説の図に使う面(点の名前を足したもの)。解説のない面は undefined。 */
export function explainStage(stageId: number): StageDef | undefined {
  const def = explainOf(stageId);
  if (!def) return undefined;
  let stage = figureStages.get(stageId);
  if (!stage) {
    const base = getStage(stageId);
    stage = { ...base, markers: [...base.markers, ...(def.points ?? [])] };
    figureStages.set(stageId, stage);
  }
  return stage;
}
