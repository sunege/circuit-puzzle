// クリアしたステージの解説(想定解の考え方と組み方のカード。T343)。図は「学ぶ」のものを使う。
import { getStage } from '../stages';
import { stageOrder, worldOf } from '../stages/worlds';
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

// world<ワールドの id>.json を置くだけで読み込む。面に入ったとき、そのワールドの分だけ読む(T364)
const FILES = import.meta.glob('./explain/world*.json', { import: 'default' }) as Record<string, () => Promise<unknown>>;

/** ワールドの id → そのファイルを読む関数。 */
const loaders = new Map(
  Object.entries(FILES).flatMap(([file, load]) => {
    const worldId = Number(/world(\d+)\.json$/.exec(file)?.[1]);
    return Number.isInteger(worldId) ? [[worldId, load] as const] : [];
  }),
);

/** 読み終えた解説(面の id → 解説)。 */
const loaded = new Map<number, ExplainDef>();
/** 読んでいる最中のワールド。終わったら外す(失敗も覚えず、次に呼ばれたら読み直す)。 */
const pending = new Map<number, Promise<void>>();
const done = new Set<number>();

/** そのワールドを読み、検証して覚える。不正なら理由つきの Error。 */
function loadWorld(worldId: number): Promise<void> {
  if (done.has(worldId)) return Promise.resolve();
  let p = pending.get(worldId);
  if (!p) {
    const load = loaders.get(worldId);
    if (!load) return Promise.resolve(); // 解説のないワールド
    p = load()
      .then((raw) => {
        const table = refTable(allChapters(), stageOrder());
        for (const d of parseExplains(expandRefs(raw, table, `解説 world${worldId}`), worldId)) loaded.set(d.stage, d);
        done.add(worldId);
      })
      .finally(() => pending.delete(worldId));
    pending.set(worldId, p);
  }
  return p;
}

/** その面のワールドの解説を読む。2 回目からは読み直さない。失敗(読み込み・検証)は reject し、覚えない。 */
export function loadExplains(stageId: number): Promise<void> {
  const world = worldOf(stageId);
  return world ? loadWorld(world.id) : Promise.resolve();
}

/** 全ワールドの解説を読む(テストと、開発用の `__cp.explainPage`・`__cp.explainTry` 用)。 */
export async function loadAllExplains(): Promise<void> {
  await Promise.all([...loaders.keys()].map(loadWorld));
}

/** 読み終えた解説の全部(面の並び順)。 */
export function allExplains(): ExplainDef[] {
  return stageOrder().flatMap((id) => loaded.get(id) ?? []);
}

/** その面の解説(まだ読んでいない・なければ undefined)。 */
export function explainOf(stageId: number): ExplainDef | undefined {
  return loaded.get(stageId);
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
