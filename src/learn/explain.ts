// クリアしたステージの解説(想定解の考え方と組み方のカード。T343)。図は「学ぶ」のものを使う。
import { getStage } from '../stages';
import { stageOrder } from '../stages/worlds';
import type { Marker } from '../board/model';
import type { StageDef } from '../stages/types';
import { allChapters } from './chapters';
import { expandRefs, refTable } from './refs';
import type { LessonBlock, LessonFigure } from './types';
import { parseExplains, withPoints } from './validateExplain';

export interface ExplainCompare {
  /** ボタンの文字。 */
  label: string;
  figure: LessonFigure;
  /** 図の下の一言。 */
  note: string;
  /** この見比べを選んだときだけ、図の下に出す文(なければ出さない)。 */
  body?: LessonBlock[];
}

export interface ExplainCard {
  title: string;
  /** figure と compare はどちらか一方だけ。 */
  figure?: LessonFigure;
  /** ボタンで切り替えて見比べる図(最初の 1 つから出す)。 */
  compare?: ExplainCompare[];
  body: LessonBlock[];
}

export interface ExplainDef {
  /** 面の id。 */
  stage: number;
  /** 結果シートの回路名の下に出す 1 文。 */
  summary: string;
  /** 波形・スペクトルの図だけで使う点の名前(「入力」など)。 */
  points?: Marker[];
  cards: ExplainCard[];
}

// world<ワールドの id>.json を置くだけで読み込む
const FILES = import.meta.glob('./explain/world*.json', { import: 'default', eager: true }) as Record<string, unknown>;

let cache: Map<number, ExplainDef> | null = null;

/** 検証済みの解説(面の id → 解説)。初回だけ検証し、不正なら理由つきの Error。 */
function explains(): Map<number, ExplainDef> {
  if (!cache) {
    const table = refTable(allChapters(), stageOrder());
    const defs = Object.entries(FILES).flatMap(([file, raw]) => {
      const worldId = Number(/world(\d+)\.json$/.exec(file)?.[1]);
      return parseExplains(expandRefs(raw, table, `解説 world${worldId}`), worldId);
    });
    cache = new Map(defs.map((d) => [d.stage, d]));
  }
  return cache;
}

/** 登録した解説の全部。 */
export function allExplains(): ExplainDef[] {
  return [...explains().values()];
}

/** その面の解説(なければ undefined)。 */
export function explainOf(stageId: number): ExplainDef | undefined {
  return explains().get(stageId);
}

const pointStages = new Map<number, StageDef>();

/** 解説の波形・スペクトルの図に使う面(`points` を印に足したもの)。解説のない面は undefined。 */
export function explainStage(stageId: number): StageDef | undefined {
  const def = explainOf(stageId);
  if (!def) return undefined;
  let stage = pointStages.get(stageId);
  if (!stage) {
    stage = withPoints(getStage(stageId), def.points); // 目標の計算は面ごとに覚えるので、同じものを使い回す
    pointStages.set(stageId, stage);
  }
  return stage;
}
