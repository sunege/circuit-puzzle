# アーキテクチャ 7 節 進行と経済(src/game)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 7. 進行と経済(src/game)

```ts
// economy.ts(初期案。プレイテストで調整)
export const PRICES = { battery: 10, resistor: 5, switch: 20, spdt: 20, capacitor: 30, diode: 40, inductor: 40, pot: 30, varcap: 40, led: 15, zener: 40, npn: 50, pnp: 50, nmos: 50, pmos: 50, opamp: 60, gateAnd: 30, gateOr: 30, gateNot: 20, gateNand: 30, gateNor: 30, gateXor: 40, transformer: 60, multiplier: 80, delay: 80 } as const; // 種類ごと(値によらない)
export const REWARD_FIRST_CLEAR = 20;
export const REWARD_PER_STAR = 5;          // 新しく取った星 1 つごと(クリアの星も含む)
export const INITIAL_INVENTORY: Readonly<Record<ItemKey, number>> = {   // 初期の品物(キーの順が初期の手持ちの並び。数は古いセーブを移すときの「無料でもらった数」だけに使う)
  'battery:1.5': 1, 'battery:9': 1, 'resistor:1000': 2, 'resistor:2000': 1, 'resistor:10000': 1, 'resistor:20000': 1,
};
export const SELL_RATE = 1.0;              // 品物(goods)を買った値段で売り戻す割合
priceOf(type): number | undefined          // PRICES の値段(コストの星・故障の面・部品代の表示に使う。progress.ts からも export)
debutStageOf(type): number | undefined     // 在庫に入る面 = PART_DEBUT_STAGE[t] ?? PART_UNLOCK_STAGE[t](progress.ts からも export)
export const PART_DEBUT_STAGE = { battery: 1, resistor: 2, switch: 5, capacitor: 6, spdt: 7, diode: 8, inductor: 16, pot: 11, varcap: 14, led: 21, zener: 22, npn: 23, pnp: 55, opamp: 26, nmos: 65, pmos: 66, gateAnd: 149, gateOr: 149, gateNot: 149, gateNand: 68, gateXor: 70, transformer: 72, multiplier: 99, delay: 109 } as const; // この面をクリアすると、その種類のすべての値が在庫に入る
/** 初登場ではないが、この面(id 149)のクリアで在庫に入り、実験室に出る(「新しい部品」には出さない)。`progress.ts` の `debutStageOf(type)`(export)は `PART_DEBUT_STAGE[t] ?? PART_UNLOCK_STAGE[t]` */
export const PART_UNLOCK_STAGE = { gateNor: 149 } as const;
export type GoodKind = 'board' | 'wire' | 'tool' | 'desk';
export interface GoodDef { id: string; kind: GoodKind; name: string; price: number; note: string; fact?: string /* 飾りの一言 */ }
export const GOODS: readonly GoodDef[]; // 盤の色(board-*)・配線の色(wire-*)・calc(回路の電卓)・作業机の飾り(desk-*)
```

### 解放と経済の決まり

- 交流電源・電流計は売らない。切替スイッチ(spdt)の価格はスイッチと同じ 20。
- 面が遊べる条件(`canPlay`。並びは `stageOrder()`): 並びの最初、1 つ前がクリア済み、または「2 つ前がクリア済みで、1 つ前が初登場の面(`PART_DEBUT_STAGE` の値の id)でない」(次の 2 面まで先に遊べ、初登場の面は飛ばせない)。
  - ワールドに `opensAfter`(面の id)があれば、そのワールドの最初の面は「`opensAfter` のクリア」だけで遊べる(並びの 1 つ前は見ない)。2 面目以降の「1 つ前・2 つ前」はそのワールドの中だけで数える。`opensAfter` のないワールドはワールドをまたいで数える。
- 部品は売り買いしない。**在庫**(置ける品物の集まり。数なし)と**★ お気に入り**(品物に付ける印の並び。数なし。置けるかどうかには関係しない)がある。
- ★ は 2 つの一覧: パズル・自作の問題・単元は `favorites`、実験室は `labFavorites`(互いに影響しない。面の `debut` を足すのは `favorites` だけ)。実験室の初期値 `LAB_DEFAULT_FAVORITES`(`stock.ts`)= 抵抗の各桁 1・2・3・4.7 と、コンデンサ(1 nF〜)・インダクタの各桁 1・2.2・4.7・6.8(一番上の 1 MΩ・1000 µF・10 H は 1 だけ)。`isFavorite(save, key, lab?)`・`toggleFavorite(save, key, lab?)`・`withLabDefaults(favorites)`。
- 在庫に入る品物(`isInStock`): 初期の品物(`INITIAL_INVENTORY` のキー)、入ったことのある面(`debutsGranted`)の `debut` の品物、種類の初登場の面(`debutStageOf`)をクリア済みでキーの値がその種類の正しい値(`parseItemKey` が通る。値段のない種類は入らない)、全開放なら値段のある種類の正しい値すべて。初登場の面に初めて入ったとき(1 回だけ)、`debut` の品物を ★ の末尾に足す。
- 盤面に置ける数 = 種類の上限(`typeLimitOf`) − 盤上のその種類(下限 0)。在庫にない・`allowedValues` にない値の品物は 0。★ かどうかは見ない。
- 値段(`PRICES`)は種類ごと(値によらず同じ)。コストの星・故障の面・部品代の表示に使い、コインは動かない。
- 報酬: 初回クリアで REWARD_FIRST_CLEAR。さらに、その面でこれまで持っていなかった星 1 つごとに REWARD_PER_STAR。単元の初回修了は `applyLearned` で +`LESSON_REWARD`(5)。

### ショップの品物(`game/goods.ts`、純粋)

- 品物の売買は部品とは別で、1 つずつ買い、買った値段で売り戻す。
- `goodOf(id)`・`boughtGood(save, id)`(`goods` にあるか。全開放を見ない。売れるかの判定)・`ownsGood(save, id)`(買ったか、`debugUnlockAll` なら GOODS のすべてで true)・`goodSellPrice(good)`(`price × SELL_RATE`)。
- 品物の種類 `GoodKind` = `board | wire | tool | desk | kit`。キットは `kit-synth`(`KIT_SYNTH_ID`。シンセサイザーのキット、1500)と `kit-tracer`(`KIT_TRACER_ID`。カーブトレーサーのキット、1000。T295)と `kit-pen`(`KIT_PEN_ID`。お絵かきのキット、1000。T300)の 3 つ。持っていると(買った・全開放)、実験室のトレイ・貼り付けに鍵盤(シンセ)・トレーサー(トレーサー)・お絵かきペン(お絵かき)が入る(`labUnlockedTypes(save?)`。save を渡さないと全部)ほか、回路例の欄「シンセのキット」(`kitExampleOpen`)・「カーブトレーサーのキット」(`tracerExampleOpen`)・「お絵かきのキット」(`penExampleOpen`)がそれぞれ開く。持っていなくても、盤にある鍵盤・トレーサー・ペン・それらを含む回路ファイル・URL・保存した回路は読めて動く(出し分けは置く・貼る・トレイだけ)。
- `buyGood`(1 回だけ。買い済み・コイン不足は Error。全開放でも払って買える)・`sellGood`(買った値段を戻し、使っている見た目なら `look` からも外す)。
- `setLook(save, 'board' | 'wire', id | undefined)`(持っていない・種類違いは Error。undefined で元に戻す)・`resetLook`・`activeLook(save)`(今当てる見た目。持っていない品物は外す)・`parseGoods`/`parseLook`(parseSave から)。`LookKind = 'board' | 'wire'`。

### セーブデータ

```ts
export interface SaveData {
  version: 6;
  coins: number;
  favorites: ItemKey[];      // ★ お気に入り(付けた順・重複なし。数はない。パズル・自作の問題用)
  labFavorites: ItemKey[];   // 実験室の ★。これがないセーブは、読むときに withLabDefaults(favorites) で一度だけ作る
  stages: Record<number, { cleared: boolean; stars: { clear: boolean; precision: boolean; cost: boolean }; lastBoard?: BoardState }>;
  debutsGranted: number[];   // debut を渡し済みの面 id(その debut の品物は在庫に入る)
  lab?: { board?: BoardState; source?: SourceParams; settings?: LabSettings; example?: string; favorites?: string[]; recent?: string[] };   // 実験室(source は古いセーブを読むためだけで、書かない。favorites = 回路例のお気に入りの鍵(入れた順)、recent = 最近開いた鍵(新しい順・5 つまで)。どちらも盤や設定を変えても消えず、`parseSave` は文字列の配列だけ残して重複を除く。知らない鍵は表示のときに飛ばす)
  debugUnlockAll?: true;     // デバッグ用の全開放(parseSave は true のときだけ残す)
  learned?: string[];        // 修了した単元の id(修了した順。形違いならこの項目だけ捨てる)
  custom?: CustomEntry[];    // 自作の問題(読み込んだ順)。CustomEntry = { key; stage(id 0); addedAt; cleared?: true; best?: StageStars }
  goods?: string[];          // 買った品物の id(買った順。parseSave は GOODS にない id と重複を捨てる)
  look?: Look;               // 使っている見た目。Look = { board?: string; wire?: string }。parseSave は ownsGood で種類の合う id だけ残す
  introSeen?: true;          // はじめての案内(T279)を見た・とばした。parseSave は true のときだけ残す
  desk?: DeskSave;           // 動く机の飾り(T301)。DeskSave = { muted?: true; tennisBest?: number }。parseDesk(`game/deskSave.ts`)は muted は true だけ、tennisBest は 0 以上の整数だけ残し(欄ごとに捨てる)、何も残らなければ欄ごと省く
}
```

- 省ける項目を足すだけなら version は上げない(古いセーブはそのまま読める)。
- **全開放**: `debugUnlockAll` があると、`canPlay` は並びにあるすべての id で true、`isInStock` は値段のある種類の正しい値すべてで true。クリア・星・`debutsGranted`・コインは変えず、星の合計・全面クリアの判定は本当にクリアした面だけで数える。付け外しは `state.ts` の `setUnlockAll(store, on)`。
- **在庫を見ない面**: `types.ts` の `isInventoryFree(stage)` = `stage.lab || stage.custom || stage.lesson`。在庫を見ない分岐(`placeableItemCount`・`fitBoardToStock`・`trayItems`・`defaultPlaceKey`・`swapChoice`・交換のポップアップ)はこれを見る。
  - 単元の面の交換は `lessonSwapKeys` の使える値のチップ 1 段(ショップなし)、トレイは `trayGroups(types, true)` の種類ごとのボタン。
  - 実験室だけの分岐(`labUnlockedTypes`・`trayTypes` の開放・`LAB_LIMITS`・測定点の足し引き・信号源の「設定」・グラフの ms 表記など)は `stage.lab` のまま。
  - 部品セットの面(`stage.kit`。T258)も在庫と ★ を見ない: `placeableItemCount` = 部品セットのその種類の `count` − 盤上の固定でない同じ種類の数(下限 0。値のある種類は値が `values` にないと 0、部品セットにない種類は 0)、`fitBoardToStock` は `values` にない値の部品と種類の `count` を超える部品を後ろから外す。`isInventoryFree` は false のまま(`kit` を別に見る)。
  - 自作の問題の `placeableItemCount` = 種類の上限 − 盤上のその種類(allowedValues は見る)、`fitBoardToStock` は上限だけで外す。
- **実験室の進行**: 実験室はいつでも開け、置ける種類はすべて出る。盤面は `save.lab.board` に保存する(`saveLabBoard` は盤面だけを書き、古い `source` は消し、`settings` は残す。設定は `saveLabSettings(save, settings)`)。
  - `labUnlockedTypes()` = 電池・実験室だけの種類と、置ける種類のすべて(`CATALOG` の順)。
  - `placeableItemCount` は `stage.lab` のとき在庫を見ず、`labUnlockedTypes()` の種類なら `Infinity`、そうでなければ 0。`fitBoardToStock` は実験室では何もしない。
  - `parseSave` は古い `classroom` を読み捨てる(エラーにしない)。`lab` の盤面・信号源を別々に検証し、不正な項目だけ捨てる(どちらも空なら `lab` ごとなし)。
- セーブの盤面の部品の種類は `catalog.ts` の `PART_TYPES` で検証する。`setting` は adjustable の部品だけが 0〜1 で持つ。`timing` は switch・spdt だけが `timingProblem` を満たす形で持てる。外れたらその盤面を含むセーブは不正。
- 保存キー: `circuit-puzzle:save:v1`(version が上がっても変えない)。読み込み失敗・破損時は初期データで始める(例外を外に出さない)。

### 自作の問題の保存とファイル(純粋)

- `game/stageFile.ts`: `StageFile`(`{ format: 'circuit-puzzle/stage'; version: 1; stage }`)・`toStageFile(stage)`(id を 0 に)・`stringifyStageFile`(2 文字字下げ)・`parseStageFile(text): { file } | { error }`(JSON・format・version・stage の形・`custom: true`・`validateStage`・`checkCustomStage`)・`encodeStageShare(file)`・`decodeStageShare(text)`(deflate-raw + base64url。共通の `game/shareCodec.ts` の `packShareText`・`unpackShareText`・`compactJson` を `labShare.ts` も使う)・`fnv1a32(text)`(UTF-8 のバイト列、16 進 8 桁)・`customKeyOf(stage)` = `fnv1a32(stringifyStageFile(toStageFile(stage)))`。
- `game/customStages.ts`: `customEntriesOf(save)`・`addCustomStage(save, stage, now): { save; key; added }`(末尾に足す。同じ key は増やさず同じ save)・`removeCustomStage(save, key)`(最後の 1 つで `custom` ごと省く)・`recordCustomResult(save, key, stars)`(星は論理和、clear なら `cleared`。コインは変えない)・`parseCustomEntries(raw)`(`parseSave` が使う。key が 16 進 8 桁でない・`custom` の印がない・`validateStage` が通らない・同じ key の 2 つ目は捨てる。想定解は解き直さない)。

### 7.1 進行ロジックとセーブ

`SaveData` と `StageStars` / `StageProgress` は `progress.ts` が export する。すべて純粋関数で、SaveData を書き換えず新しいものを返す。

```ts
// src/game/progress.ts
createInitialSave(): SaveData
isCleared(save, stageId): boolean
shouldShowIntro(save): boolean                        // はじめての案内を自動で出すか(T279)。introSeen なし・stages が空・learned なし・lab なし のときだけ true
canPlay(save, stageId, worlds?): boolean              // 7 の解放の規則。並びにない id は false
unlockSources(stageId, worlds?): number[]             // 解放の条件の面の id(どれかをクリアすると遊べる。並びの順。最初の面は []、id 5 は [3, 4]、id 6 は [5]。opensAfter のワールドの最初の面は [opensAfter])
nextPlayableId(save, stageId, worlds?): number | null  // 結果シートの「次へ」の行き先。最後の面・次がまだ遊べないときは null(「一覧へ」になる)
nextPick(save, worlds?): number | null                // 一覧の「つぎの面」(3.73): 一番後ろのクリア済みより後の最初の「遊べて未クリア」。なければ先頭から。全部クリアは null
enterStage(save, stage): { save; granted }            // 初めて入る面の debut を ★ の末尾に足す(すでにあれば足さない)。granted: Record<ItemKey, number> は UI 表示用(なければ {})
applyClear(save, stageId, stars, board): { save; coinsEarned }  // 星は論理和、lastBoard も保存
saveStageBoard(save, stageId, board): SaveData        // 未クリアでも途中の盤面を保存
priceOf(type) / debutStageOf(type)                    // economy.ts の再 export
placeableItemCount(save, stage, board, key): number   // 7 の式。固定部品は数えない
fitBoardToStock(save, stage, board): BoardState       // 前回の盤面を在庫と種類ごとの上限(typeLimitOf)に合わせる(在庫にない部品・超えた部品を後ろから外す。固定部品・配線は残す)

// src/game/stock.ts(progress.ts からも再 export)
isInStock(save, key): boolean                         // 7 の在庫
stockKeys(save, type): ItemKey[]                      // その種類の在庫の品物(値の小さい順。値のない種類は [type] か [])
isFavorite(save, key): boolean
addFavorite(save, key): SaveData                      // 末尾に足す。parseItemKey が通らないキー・すでにあれば同じ save(在庫は見ない)
toggleFavorite(save, key): SaveData                   // 付け外し。parseItemKey が通らないキーは同じ save(在庫は見ない)
INITIAL_KEYS / debutOfStage(stageId)                  // 初期の品物のキー / 面の debut(面がなければ {})

// src/game/save.ts
interface KeyValueStorage { getItem(key): string | null; setItem(key, value): void }
SAVE_KEY = 'circuit-puzzle:save:v1'
// src/game/deskSave.ts(T301): parseDesk(raw) / isDeskMuted(save) / setDeskMuted(save, muted)(変わらなければ同じ save。空になれば desk を省く) / recordTennisBest(save, rally)(長いときだけ。T304 が使う)
loadSave(storage): SaveData        // ない・壊れ・形違い・getItem の例外は createInitialSave()
writeSave(storage, save): void
exportSave(save): string / importSave(text): SaveData   // 不正なら Error
parseSave(raw: unknown): SaveData | null           // 返り値は常に version 6。★(favorites。version 5 の hand を移す)のキーは parseItemKey で検証し、正しいキーだけを重複なしで残す(在庫にないキーも残す。置けるかは在庫で決まる)
```

- `lastBoard` の扱い(`parseSave`・`gotoStage`):
  - 固定の配線は読むときに捨て(`parseBoard`)、`gotoStage` が `withoutFixedWires` のあと `withStageFixtures` で付け直す。
  - `markerMoves` は読み書きする(形が不正なら項目ごと捨てる。盤面は読む)。動かした固定部品は `lastBoard` の位置で戻る(`withFixedParts` は同じ id を重ねない)。`gotoStage` は `withStageFixtures` のあと `restoreFixtures` で、動かせない固定部品・OUT を面の定義に戻す。
  - 長さ 0・重複の配線は拒否せず `normalizeWires` で掃除して読む。`gotoStage` も `fitBoardToStock` のあとに `normalizeWires` を通す。
- 移行:
  - version 4(品物ごとの個数): 持っていた品物(個数 1 以上・正しいキーだけ)を全部 `favorites` に入れる。並びは初期の品物の順のあとに、`CATALOG` の種類の順・値の小さい順。コインに、買った分を戻す = 品物ごとに max(0, 持っていた数 − 無料でもらった数) × その種類の値段(無料 = 初期の数 + `debutsGranted` の面の `debut` の数)。星・クリア・`debutsGranted`・品物・見た目・実験室・自作の問題・学ぶは残す。個数が壊れていれば不正。
  - version 1〜3(種類ごとの個数): 古い手持ちは `PRICES` の値段でコインに換え、`favorites` は初期の品物、`debutsGranted` は空にする(面に入り直すと `debut` を ★ に足す)。コイン・星・クリアは残す。version 1・2 の `lastBoard` は捨てる(盤の座標が変わったため)。version 3 の `lastBoard` は残す。
