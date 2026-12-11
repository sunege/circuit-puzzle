# T89: 実験室で電源を自由に置く・消す、部品は数の制限なし

## 目的
実験室は固定の電池 9 V と信号源が 1 つずつで、電源を増やせない。部品も手持ちの数しか置けず(コンデンサを持っていないと「手持ち不足」)、試したいことが試せない。実験室では**電池と信号源をトレイから好きなだけ置いて消せ**、**開放済みの種類の部品は数・値の制限なし**で置けるようにする。

## 読むもの
- `docs/architecture.md` の 6(`LAB_STAGE`・`typeLimitOf`・`constraintsOf`・自由な面)・7(`LabSave`・`parseSave`)・8.7(トレイ・`availabilityReason`)・8.14(実験室)・T81 の交換・T82 のトレイ・T87 の `fixtures.ts`
- `src/stages/lab.ts`、`src/stages/types.ts`、`src/board/catalog.ts`、`src/board/model.ts`(`addPart`・`validateBoard`)、`src/game/progress.ts`(`saveLabBoard`・`saveLabSource`・`fitBoardToInventory`・`isPurchasable`)、`src/game/economy.ts`(`PART_DEBUT_STAGE`)、`src/game/save.ts`(`parseLab`)、`src/ui/state.ts`(`gotoStage`・`setLabSource`)、`src/ui/placement.ts`、`src/ui/trayModel.ts`、`src/ui/swapModel.ts`、`src/ui/board/selection.ts`(ツールバーの項目)、`src/ui/screens/labMode.ts`、`src/ui/screens/play.ts`

## 作るもの
- **実験室の定義**(`lab.ts`): `fixedParts` を空にする。盤面の保存がないときの初めの盤面 `labInitialBoard()` = 電池 9 V((0,8) rot 90)と信号源(`LAB_DEFAULT_SOURCE`、(3,10) rot 90)を**ふつうの部品**(`fixed` なし)として置いたもの。`LAB_SOURCE_ID` と `withLabSource` はなくす(使っている所を直す)。目標文・ヒントを「電池と信号源もトレイから置けます。信号源を選んで『設定』で波を変えます」の趣旨に直す。
- **開放済みの種類**(純粋。`progress.ts`): `labUnlockedTypes(save): PartType[]` = 電池・信号源と、置ける種類のうち「初登場の面(`PART_DEBUT_STAGE`)をクリア済み」か「1 個以上持っている」か「`debugUnlockAll`(T79)」のもの。並びは `CATALOG` の順。
- **数と値の制限なし**(実験室 = `stage.lab` のときだけ)
  - `typeLimitOf(lab, type)`: 開放済みかを問わず電池・信号源・置ける種類は `Infinity`(電流計など置けない種類は 0)。`constraintsOf` も同じ。トレイに出すのは `labUnlockedTypes` だけ。
  - 置けるか(`availabilityReason`・`availableCount`・`placeableItemCount` を呼ぶ所): 実験室では手持ちを見ず、開放済みの種類なら `'ok'`。値は候補のすべて。
  - `fitBoardToInventory` は実験室では何もしない(`gotoStage`)。
  - 交換(T81): 実験室では、手持ちの段を出さず最初からすべての値の格子を出し、チップは値段の代わりに空(押すとそのまま交換。買わない)。置いたときの値の選択(T82)も同じ。電池は 1.5・3・5・9 V から選ぶ。
  - T80 のショップの「盤に置いている品物は売れない」は、実験室から来たときは数えない(実験室の部品は手持ちを使わない)。
  - トレイの「買う」は実験室では出さない。
- **信号源を置く**: `acSource` は `CATALOG` では置けない種類のまま、実験室のトレイだけに出す。置くと `params: LAB_DEFAULT_SOURCE`。
- **信号源の設定**: 盤の信号源を選ぶと、ツールバーに「〜 設定」(`data-action="source"`。回転・削除と並ぶ)。押すと今の `openLabSource` のシートをその部品の params で開き、選ぶたびに `setPartParams(board, id, params)`(`model.ts` に足す。信号源で、固定部品でなく、同じ値でなければ新しい盤面)を履歴に積む(シートを開いている間の変更は 1 件にまとめる)。ヘッダーの「信号源」ボタンはやめ、ほかの面と同じ「ヒント」にする。
- **セーブ**
  - `LabSave.source` は読み込むときに使うだけにして、書かない。`saveLabBoard` は盤面だけを保存する。`setLabSource` はなくす。
  - 古い実験室の盤面を移す(純粋。`lab.ts`): `migrateLabBoard(board, source?)` = id `b1`・`v1` の固定部品から `fixed` を外し、`v1` の params を `source`(あれば)にする。`gotoStage` が実験室の保存した盤面に通す。version は上げない。
- テスト: `labUnlockedTypes`(初期セーブは電池・信号源・抵抗・スイッチ…など持っている種類、面のクリアで増える、全開放で全部)。実験室の `typeLimitOf`・`availabilityReason` が手持ち 0 でも `'ok'`。`migrateLabBoard` が古い保存(固定の b1・v1・source あり)を移す。`setPartParams`。実験室で電池を 3 個・信号源を 2 個置いた盤面が `validateBoard` を通り `evaluateBoard` できる。
- architecture.md の 6・7・8.14 を書き換え、10「第 5 回の改善」の T89 を「実装済み」にする。

## 受け入れ基準
- [ ] T72 の実験室の盤面が残っているセーブで実験室に入ると、電池と信号源がそのまま(ふつうの部品として)残り、信号源の設定も引き継がれる
- [ ] コンデンサの初登場の面(面 9「ゆっくり上がる」、id 6)をクリア済みで、コンデンサを 1 個も持っていないセーブで、実験室のトレイからコンデンサを何個でも置ける。値は 0.1 µF〜1000 µF のどれでも選べる
- [ ] 電池を 2 個目・信号源を 2 個目として置け、それぞれ別の電圧・波にでき、消せる
- [ ] 実験室に置いた部品で、ショップの手持ちとコインが変わらない
- [ ] ふつうの面の手持ち・上限の扱いが変わらない(既存のテストが通る)
- [ ] `npm run check` が成功する

## 対象外
- 測定点を足す・消す・動かすこと(T90)
- 実験室の観測時間を変えること

## 実装メモ
- 実験室は `typeLimitOf`・`constraintsOf`・`placeableItemCount`・`trayTypes`/`trayItems`・`swapChoice`(新しい `free`)・`fitBoardToInventory` が `stage.lab` で分岐(StageLike に `lab` を足した)。信号源を置くため `parseItemKey` は `acSource` を例外で読む(`items.test` を更新。セーブの手持ちにこのキーを書いても害はない)。
- 初めの盤面は `labInitialBoard()`(p1 電池 9 V・p2 信号源)。`gotoStage` が保存した盤面を `migrateLabBoard` に通す(古い `lab.source` は v1 の params に移すだけ)。`saveLabBoard` は盤面だけ書く。T72 からの「元に戻すで信号源が戻らない」は、設定が盤面の params になったので解消。
- 信号源の設定は `screens/sourceSheet.ts`(`setPartParams`。開いている間は最初だけ `pushBoard`、あとは新しい `replaceBoard`)。`onFixedPartTap` の流用はやめ `onSourceSettings`。ヘッダーは「ヒント」に戻した。
- 実験室のトレイで置く値は最後に使った値か既定の値(電池なら 9 V)、置いた直後は全値の格子を開く(コンデンサは 0.1 µF〜1000 µF の 25 値)。ショップの初期タブは実験室から来ると電池になる(以前は抵抗)。
- T90 向け: 初めの盤面は `lab.ts` の `labInitialBoard()`、電源はふつうの部品なので `fixtures.ts` の動かせる固定部品は実験室では空。測定点は `stage.markers`(OUT1・OUT2)と `markerMoves` のまま。
