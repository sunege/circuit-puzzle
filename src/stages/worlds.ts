// 面の一覧のまとまり(ワールド)。一覧の見出しに使う(T55)。

export interface WorldDef {
  /** 1 から。見出しの頭に出す番号。 */
  id: number;
  title: string;
  /** このワールドの最初と最後の面(両端を含む)。 */
  firstStage: number;
  lastStage: number;
}

export const WORLDS: readonly WorldDef[] = [
  { id: 1, title: '直流と時間', firstStage: 1, lastStage: 10 },
  { id: 2, title: '波の形を変える', firstStage: 11, lastStage: 15 },
  { id: 3, title: 'コイル', firstStage: 16, lastStage: 20 },
  { id: 4, title: '半導体', firstStage: 21, lastStage: 25 },
  { id: 5, title: 'オペアンプ', firstStage: 26, lastStage: 30 },
];

/** その面が入るワールド(なければ undefined)。 */
export function worldOf(stageId: number): WorldDef | undefined {
  return WORLDS.find((w) => w.firstStage <= stageId && stageId <= w.lastStage);
}

/** 面の並びをワールドごとに分ける(ワールドの順。面のないワールドは出さず、どのワールドにも入らない面は捨てる)。 */
export function groupByWorld<T extends { id: number }>(stages: readonly T[]): { world: WorldDef; stages: T[] }[] {
  return WORLDS.map((world) => ({
    world,
    stages: stages.filter((s) => world.firstStage <= s.id && s.id <= world.lastStage),
  })).filter((g) => g.stages.length > 0);
}
