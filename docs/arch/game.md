# アーキテクチャ 7 節 進行と経済(src/game)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 7. 進行と経済(src/game)

```ts
// economy.ts(初期案。プレイテストで調整)
export const PRICES = { battery: 10, resistor: 5, switch: 20, spdt: 20, capacitor: 30, diode: 40, inductor: 40, pot: 30, varcap: 40, led: 15, zener: 40, npn: 50, pnp: 50, nmos: 50, pmos: 50, opamp: 60, gateAnd: 30, gateOr: 30, gateNot: 20, gateNand: 30, gateNor: 30, gateXor: 40, transformer: 60 } as const; // 種類ごと(値によらない。setting も関係しない)
export const REWARD_FIRST_CLEAR = 20;
export const REWARD_PER_STAR = 5;          // 新しく取った星 1 つごと(クリアの星も含む)
export const INITIAL_INVENTORY: Readonly<Record<ItemKey, number>> = {   // T31: 品物ごと
  'battery:1.5': 1, 'battery:9': 1, 'resistor:1000': 2, 'resistor:2000': 1, 'resistor:10000': 1, 'resistor:20000': 1,
};
export const SELL_RATE = 1.0;              // 買値と同額で売り戻せる
export const PART_DEBUT_STAGE = { battery: 1, resistor: 2, switch: 5, capacitor: 6, spdt: 7, diode: 8, inductor: 16, pot: 11, varcap: 14, led: 21, zener: 22, npn: 23, pnp: 55, opamp: 26, nmos: 65, pmos: 66, gateNand: 68, gateXor: 70, transformer: 72 } as const; // この面をクリアするとショップで買える
/** 初登場ではないが、この面(id 68)のクリアで買え、実験室に出る(T121。「新しい部品」には出さない)。`progress.ts` の `debutStageOf(type)`(export)は `PART_DEBUT_STAGE[t] ?? PART_UNLOCK_STAGE[t]` */
export const PART_UNLOCK_STAGE = { gateAnd: 68, gateOr: 68, gateNot: 68, gateNor: 68 } as const;
/** ショップの品物(T185。desk は T186)。 */
export type GoodKind = 'board' | 'wire' | 'tool' | 'desk';
export interface GoodDef { id: string; kind: GoodKind; name: string; price: number; note: string; fact?: string /* 飾りの一言(T186) */ }
export const GOODS: readonly GoodDef[]; // board-green/board-paper/board-navy 120・wire-red/wire-orange/wire-green 60・calc(回路の電卓)200・飾り(T186。値段の順)desk-mug 30・desk-plant 60・desk-tester 80・desk-iron 100・desk-breadboard 120・desk-tube 150・desk-scope 250・desk-trophy 500(合計 2030)
```

- **ショップの品物**(T185、`game/goods.ts`、純粋): `goodOf(id)`・`boughtGood(save, id)`(`goods` にあるか。授業モードを見ない。売れるかの判定)・`ownsGood(save, id)`(買ったか、`classroom`・`debugUnlockAll` なら GOODS のすべてで true)・`goodSellPrice(good)`(`price × SELL_RATE`)・`buyGood`(1 回だけ。買い済み・コイン不足は Error。授業モードでも払って買える)・`sellGood`(買った値段を戻し、使っている見た目なら `look` からも外す)・`setLook(save, 'board' | 'wire', id | undefined)`(持っていない・種類違いは Error。undefined で元に戻す)・`resetLook`・`activeLook(save)`(今当てる見た目。持っていない品物(授業モードを外した後など)は外す)・`parseGoods`/`parseLook`(parseSave から)。`LookKind = 'board' | 'wire'`。部品の `buy`/`sell` とは別。

- 交流電源は MVP では売らない(自由制作は対象外)。切替スイッチ(spdt)の価格は設計書にないため、スイッチと同じ 20 とする。
- ワールドに `opensAfter`(面の id。T103)があれば、そのワールドの最初の面は「`opensAfter` のクリア」だけで遊べ(並びの 1 つ前は見ない)、2 面目以降の「1 つ前・2 つ前」はそのワールドの中だけで数える。`opensAfter` のないワールドは次の規則のままワールドをまたいで数える。
- 面は「並び(`stageOrder()`)の最初」「1 つ前の面がクリア済み」「2 つ前がクリア済みで、1 つ前が初登場の面(`PART_DEBUT_STAGE` の値の id)でない」のどれかで遊べる(T50、T73 で並び順に。次の 2 面まで先に遊べ、初登場の面は飛ばせない)。
- 素子は、その素子が初登場する面をクリアするとショップで買える(電池・抵抗は面 1・2)。
- 初登場の面に初めて入ったとき、`debut` の品物を手持ちに加える(1 回だけ)。
- 手持ちは**品物ごと**、面の上限は**種類ごと**(T31)。盤面に置ける数 = min(種類の上限 − 盤上のその種類, 手持ちのその品物 − 盤上のその品物)。`allowedValues` にない値の品物は 0。種類の上限は `typeLimitOf`(自由な面は電池 0・ほか無制限なので、手持ちだけで決まる。T50)。
- 値段は種類ごと(値によらず同じ)。売値は同額。
- 報酬: 初回クリアで REWARD_FIRST_CLEAR。さらに、その面でこれまで持っていなかった星 1 つごとに REWARD_PER_STAR。

```ts
export interface SaveData {
  version: 4;
  coins: number;
  inventory: Record<ItemKey, number>;   // 品物ごと(0 の項目はなくてよい)
  stages: Record<number, { cleared: boolean; stars: { clear: boolean; precision: boolean; cost: boolean }; lastBoard?: BoardState }>;
  debutsGranted: number[];   // debut を支給済みの面 id
  lab?: { board?: BoardState; source?: SourceParams; settings?: LabSettings };   // 実験室の盤面(T72。省ける。version は上げない)。source は T88 までのセーブを読むためだけで、T89 から書かない
  debugUnlockAll?: true;                                  // デバッグ用の全開放(T79。省ける。parseSave は true のときだけ残す)
  classroom?: true;                                       // 授業モード(T96。省ける。実験室がすぐ開き、全種類が出る)
  learned?: string[];                                     // 修了した単元の id(T141。修了した順。省ける。parseSave は形違いならこの項目だけ捨てる)。applyLearned で初回 +LESSON_REWARD(5)コイン
  custom?: CustomEntry[];                                 // 自作の問題(T108。省ける。読み込んだ順)。CustomEntry = { key; stage(id 0); addedAt; cleared?: true; best?: StageStars }
  goods?: string[];                                       // 買った品物の id(T185。買った順。省ける。parseSave は GOODS にない id と重複を捨てる)
  look?: Look;                                            // 使っている見た目(T185。Look = { board?: string; wire?: string }。parseSave は ownsGood で種類の合う id だけ残す)
}
```

- **全開放**(T79): `debugUnlockAll` があると、`canPlay` は並びにあるすべての id で true(並びにない id は false)、`canPlayLab` は true、`isPurchasable` は値段のある品物すべてで true。クリア・星・`debutsGranted`・コインは変えず、星の合計・全面クリアの判定は本当にクリアした面だけで数える。付け外しは `state.ts` の `setUnlockAll(store, on)`。
- **手持ちを使わない面**(T108): `types.ts` の `isInventoryFree(stage)` = `stage.lab || stage.custom || stage.lesson`。手持ちを見ない分岐(`trayItems`(値は候補のすべて)・`defaultPlaceKey`・`swapChoice`(free)・`ownedSwapKeys`・交換のポップアップ(最初から値の格子、`lab` の桁。ただし単元の面は `lessonSwapKeys` の使える値のチップ 1 段でショップなし、トレイは `trayGroups(types, true)` で種類ごとのボタン。T176)・選んだ部品の交換・ショップの売れる数)はこれを見る。実験室だけの分岐(`labUnlockedTypes`・`trayTypes` の開放・`LAB_LIMITS`・測定点を足す・消す・信号源の「設定」・グラフの ms 表記など)は `stage.lab` のまま。自作の問題では `placeableItemCount` = 種類の上限 − 盤上のその種類(手持ちを見ない。allowedValues は見る)、`fitBoardToInventory` は上限だけで外す。トレイの種類は `limits` が 1 以上の種類(ふつうの上限のある面と同じ)。
- **自作の問題の保存とファイル**(T108、純粋): `game/stageFile.ts` の `StageFile`(`{ format: 'circuit-puzzle/stage'; version: 1; stage }`)・`toStageFile(stage)`(id を 0 に)・`stringifyStageFile`(2 文字字下げ)・`parseStageFile(text): { file } | { error }`(JSON・format・version・stage の形・`custom: true`・`validateStage`・`checkCustomStage`)・`encodeStageShare(file)`・`decodeStageShare(text)`(T96 と同じ deflate-raw + base64url。共通の `game/shareCodec.ts` の `packShareText`・`unpackShareText`・`compactJson` を `labShare.ts` も使う)・`fnv1a32(text)`(UTF-8 のバイト列、16 進 8 桁)・`customKeyOf(stage)` = `fnv1a32(stringifyStageFile(toStageFile(stage)))`。`game/customStages.ts` の `customEntriesOf(save)`・`addCustomStage(save, stage, now): { save; key; added }`(末尾に足す。同じ key は増やさず同じ save)・`removeCustomStage(save, key)`(最後の 1 つで `custom` ごと省く)・`recordCustomResult(save, key, stars)`(星は論理和、clear なら `cleared`。コインは変えない)・`parseCustomEntries(raw)`(`parseSave` が使う。key が 16 進 8 桁でない・`custom` の印がない・`validateStage` が通らない・同じ key の 2 つ目は捨てる。読むときは想定解を解き直さない)。version は 4 のまま。
- **実験室の進行**(T72): `canPlayLab(save)` = 面 10(`LAB_UNLOCK_STAGE`)をクリア済み。盤面は `stages` ではなく `save.lab.board` に保存する(`saveLabBoard` は盤面だけを書き、古い `source` は消す。T89)。`labUnlockedTypes(save)`(T89)= 電池・信号源と、置ける種類のうち初登場の面(`PART_DEBUT_STAGE`)をクリア済み・1 個以上持っている・全開放のもの(`CATALOG` の順。トレイに出す種類)。`placeableItemCount` は `stage.lab` のとき手持ちを見ず、開放済みの種類なら `Infinity`、そうでなければ 0。`fitBoardToInventory` は実験室では何もしない。`parseSave` は `lab` の盤面・信号源を別々に検証し、不正な項目だけ捨てる(どちらも空なら `lab` ごとなし)。

- セーブの盤面の部品の種類は `catalog.ts` の `PART_TYPES` で検証する(T44。前は save.ts に独自の一覧があり、新しい種類を含む盤面でセーブ全体が初期化された)。`setting` は adjustable の部品だけが 0〜1 で持つ(T45。外れたらその盤面を含むセーブは不正)。`timing` は switch・spdt だけが `timingProblem` を満たす形で持てる(T70。外れたらその盤面を含むセーブは不正。省略できる項目なので version は上げず、古いセーブはそのまま読める)。
- 保存キー: `circuit-puzzle:save:v1`(version が上がっても変えない)。version 1〜3 のデータも読める(7.1 を参照)。読み込み失敗・破損時は初期データで始める(例外を外に出さない)。
- 書き出し: SaveData を JSON 文字列にする。読み込み: 検証して不正なら拒否。

### 7.1 進行ロジックとセーブ(T15 で実装済み)

`SaveData` と `StageStars` / `StageProgress` は `progress.ts` が export する。すべて純粋関数で、SaveData を書き換えず新しいものを返す。

```ts
// src/game/progress.ts
createInitialSave(): SaveData
isCleared(save, stageId): boolean
canPlay(save, stageId, worlds?): boolean              // 7 の解放の規則(T50。T73 で並び順。並びにない id は false)
unlockSources(stageId, worlds?): number[]             // 解放の条件の面の id(どれかをクリアすると遊べる。並びの順。最初の面は []、id 5 は [3, 4]、id 6 は [5]。opensAfter のワールドの最初の面は [opensAfter]。T103)
nextPlayableId(save, stageId, worlds?): number | null  // 結果シートの「次へ」の行き先。並びで次の面。最後の面・次がまだ遊べないときは null(「一覧へ」になる。T103)
LAB_UNLOCK_STAGE = 10                                 // 実験室を開く面の id(表示は displayNo)
ownedCount(save, key) / ownedTypeCount(save, type)     // 品物の手持ち / その種類の品物の合計(T31)
enterStage(save, stage): { save; granted }            // debut を 1 回だけ支給。granted: Record<ItemKey, number> は UI 表示用(なければ {})
applyClear(save, stageId, stars, board): { save; coinsEarned }  // 星は論理和、lastBoard も保存
saveStageBoard(save, stageId, board): SaveData        // 未クリアでも途中の盤面を保存
priceOf(type): number | undefined                     // PRICES の値段
isPurchasable(save, key): boolean                     // キーが正しく、種類の PART_DEBUT_STAGE の面がクリア済み、かつ PRICES にある
buy(save, key) / sell(save, key): SaveData            // 1 個ずつ。不可なら Error。売って 0 になった項目は消す
placeableItemCount(save, stage, board, key): number   // 7 の式。固定部品は数えない(T31)
fitBoardToInventory(save, stage, board): BoardState   // 前回の盤面を、品物ごとの手持ちと種類ごとの上限(typeLimitOf)に合わせる(超えた部品を後ろから外す。固定部品・配線は残す)

// src/game/save.ts
interface KeyValueStorage { getItem(key): string | null; setItem(key, value): void }
SAVE_KEY = 'circuit-puzzle:save:v1'
loadSave(storage): SaveData        // ない・壊れ・形違い・getItem の例外は createInitialSave()
writeSave(storage, save): void
exportSave(save): string / importSave(text): SaveData   // 不正なら Error
parseSave(raw: unknown): SaveData | null           // 返り値は常に version 4。version 4 の手持ちのキーは parseItemKey で検証する
// T74: lastBoard の固定の配線は読むときに捨て(parseBoard)、gotoStage も withoutFixedWires のあと withStageFixtures で付け直す
// T87: lastBoard の markerMoves を読み書きする(形が不正なら項目ごと捨てる。盤面は読む)。動かした固定部品は lastBoard の位置で戻る
//      (withFixedParts は同じ id を重ねない)。gotoStage は withStageFixtures のあと restoreFixtures で、動かせない固定部品・OUT を面の定義に戻す
// T56: lastBoard の長さ 0・重複の配線は拒否せず normalizeWires で掃除して読む。UI の gotoStage も fitBoardToInventory のあとに normalizeWires を通す
// 移行(T31): version 1〜3 の手持ち(種類ごと)は PRICES の値段でコインに換えて返し、手持ちは INITIAL_INVENTORY、
// debutsGranted は空にする(面に入り直すと新しい支給を受け取る)。コイン・星・クリアは残す。
// version 1・2 の lastBoard は捨てる(盤の座標が変わったため。v1 → 13×13、v2 → GND レール)。version 3 の lastBoard は残す
```
