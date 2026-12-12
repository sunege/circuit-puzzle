// 面の一覧のまとまり(ワールド)と、面の並び・表示の番号(T55、T73)。
// 面の id はセーブのキーで、並び順や表示の番号とは別。並びは各ワールドの `stages`(id の列)で決める。

export interface WorldDef {
  /** 1 から。見出しの頭に出す番号。 */
  id: number;
  title: string;
  /** このワールドの面の id を、並び順に。 */
  stages: readonly number[];
  /** この面(id)をクリアするとワールドの最初の面が遊べる(T103)。省くと並びの 1 つ前から続く。 */
  opensAfter?: number;
}

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const WORLDS: readonly WorldDef[] = [
  { id: 1, title: '直流と時間', stages: [1, 31, 2, 32, 3, 4, 5, 38, 6, 7, 39, 8, 9, 33, 10] },
  { id: 2, title: '波の形を変える', stages: range(11, 15) },
  { id: 3, title: 'コイル', stages: [16, 17, 34, 18, 19, 20] },
  { id: 4, title: '半導体', stages: [21, 22, 23, 35, 24, 36, 25] },
  { id: 5, title: 'オペアンプ', stages: [26, 27, 28, 29, 37, 30] },
  { id: 6, title: '調べる', stages: [40, 44, 41, 45, 42, 46, 43, 47], opensAfter: 10 },
  { id: 7, title: '増幅', stages: [50, 51, 52, 53, 54, 55, 56, 57, 58], opensAfter: 25 },
  { id: 8, title: '論理', stages: [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71], opensAfter: 23 },
  { id: 9, title: '電源アダプタ', stages: [72, 73, 74, 75, 76, 77, 78, 79], opensAfter: 25 },
  { id: 10, title: 'オーディオアンプ', stages: [80, 81, 82, 83, 84, 85], opensAfter: 56 },
  { id: 11, title: 'AM ラジオ', stages: [86, 87, 88, 89, 90, 91], opensAfter: 56 },
  { id: 12, title: 'シンセサイザー 1: 音を作る', stages: [92, 93, 94, 95, 96, 97], opensAfter: 30 },
  { id: 13, title: 'シンセサイザー 2: 音を動かす', stages: [98, 99, 100, 101, 102, 103, 104], opensAfter: 30 },
  { id: 14, title: 'エフェクター', stages: [105, 106, 107, 108, 112, 109, 110, 111], opensAfter: 30 },
  { id: 15, title: 'DC-DC コンバータ', stages: [113, 114, 115, 116, 117, 118, 119, 121, 120], opensAfter: 30 },
];

// 以下の関数は、ワールドの一覧を省くと WORLDS を使う(テストで並びを入れ替えて確かめられるように引数で受ける)。

/** 全ワールドを順につないだ面の id の列。 */
export function stageOrder(worlds: readonly WorldDef[] = WORLDS): number[] {
  return worlds.flatMap((w) => w.stages);
}

/** 並びの中の位置(0 から)。並びにない id は -1。 */
export function orderIndex(id: number, worlds: readonly WorldDef[] = WORLDS): number {
  return stageOrder(worlds).indexOf(id);
}

/** 表示の番号(1 から)。並びにない id は 0。 */
export function displayNo(id: number, worlds: readonly WorldDef[] = WORLDS): number {
  return orderIndex(id, worlds) + 1;
}

/** 並びで次の面の id。最後の面・並びにない id は null。 */
export function nextStageId(id: number, worlds: readonly WorldDef[] = WORLDS): number | null {
  const order = stageOrder(worlds);
  const i = order.indexOf(id);
  return i < 0 || i + 1 >= order.length ? null : order[i + 1];
}

/** その面が入るワールド(なければ undefined)。 */
export function worldOf(stageId: number, worlds: readonly WorldDef[] = WORLDS): WorldDef | undefined {
  return worlds.find((w) => w.stages.includes(stageId));
}

/** 面の並びをワールドごとに分ける(ワールドの順、ワールドの中は並び順。面のないワールドは出さず、どのワールドにも入らない面は捨てる)。 */
export function groupByWorld<T extends { id: number }>(
  stages: readonly T[],
  worlds: readonly WorldDef[] = WORLDS,
): { world: WorldDef; stages: T[] }[] {
  return worlds
    .map((world) => ({
      world,
      stages: world.stages.flatMap((id) => stages.filter((s) => s.id === id)),
    }))
    .filter((g) => g.stages.length > 0);
}
