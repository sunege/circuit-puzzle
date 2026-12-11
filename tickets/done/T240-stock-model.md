# T240: 素子の売買をやめ、数のない在庫と手持ちにする(進行とセーブ)

## 目的
ユーザーの決定(2026-12-05)。ショップで素子を買う意味がなくなったので、売り買いをやめる。
- **在庫**: 置ける品物の集まり(数なし)。
- **手持ち**: 在庫からトレイに出しておく品物の並び(数なし)。
このチケットは `src/game` の純粋なロジックとセーブだけを変える。画面(トレイ・交換・ショップ)は T241。

## 読むもの
- `docs/spec.md` の「ゲームループと経済」と「在庫と手持ち(フェーズ 3.46)」
- `docs/arch/game.md` 7 節の全体(解放と経済の決まり・セーブデータ・7.1)
- `src/game/economy.ts`・`src/game/progress.ts`・`src/game/save.ts`
- `src/board/eseries.ts`(種類ごとの値の一覧)と、`isPurchasable` が値の正しさを確かめている所
- `src/e2e/playthrough.test.ts`(通しのテスト)
- 呼び出し元は `grep -rn "buy(\|sell(\|ownedCount\|ownedTypeCount\|isPurchasable\|placeableItemCount\|fitBoardToInventory\|inventory" src --include=*.ts` で引く

## 作るもの

### 在庫
- `isInStock(save, key): boolean`(名前は任せる)。true になるのは次のどれか。
  - 初期の品物(今の `INITIAL_INVENTORY` のキー)
  - 入ったことのある面(`debutsGranted`)の `debut` の品物
  - 種類の `debutStageOf(type)` の面がクリア済みで、キーの値がその種類の正しい値(今の `isPurchasable` と同じ判定。値段のない種類は入らない)
  - `debugUnlockAll`(授業モード・全開放)なら、値段のある種類の正しい値すべて
- `stockKeys(save, type): ItemKey[]`: その種類の在庫の品物を、値の小さい順に。T241 の格子が使う。

### 手持ち
- `SaveData` を version 5 にし、`inventory: Record<ItemKey, number>` を `hand: ItemKey[]`(足した順、重複なし)に置き換える。
- `createInitialSave()` の `hand` は、初期の品物のキー(今の `INITIAL_INVENTORY` の順)。
- `addToHand(save, key)`(在庫にないキーは Error。すでにあれば同じ save)・`removeFromHand(save, key)`(なければ同じ save)・`inHand(save, key)`。
- `enterStage`: `debut` の品物を手持ちの末尾に足す(すでにあれば足さない)。面ごとに 1 回だけ(`debutsGranted`)は今のまま。`granted` は UI の表示用に今の形で返してよい。

### 置ける数
- `placeableItemCount(save, stage, board, key)`: 在庫にない、または `allowedValues` にない品物は 0。それ以外は「種類の上限(`typeLimitOf`) − 盤上のその種類」(0 未満は 0)。手持ちに入っているかは見ない(トレイに出ていなくても、在庫にあれば置ける)。実験室・自作・単元の面の分岐は今のまま。
- `fitBoardToInventory` は `fitBoardToStock`(名前は任せる)にし、在庫にない品物の部品と、種類の上限を超えた部品を後ろから外す。固定部品・配線は残す。

### 消すもの
- 部品の `buy`・`sell`・`isPurchasable`・`ownedCount`・`ownedTypeCount` と、そのテスト。呼び出し元は、T241 で画面を直すまでのつなぎとして、在庫・手持ちの関数に置き換えるか、ボタンを出さないようにする(型が通り、テストが通ればよい。見た目は T241)。
- `PRICES`・`priceOf` は残す(コストの星・故障の面・部品代の表示)。`SELL_RATE` は品物(`goods.ts`)が使うので残す。
- 詰み防止の経済のテスト(買い物の数字)。

### セーブの移し替え(`parseSave`)
- version 4 → 5:
  - `hand` = 持っていた品物(数が 1 以上)のキー。並びは、初期の品物の順のあとに、`CATALOG` の種類の順・値の小さい順。正しくないキーは捨てる。
  - コインに、買った分を戻す。品物ごとに「持っていた数 − 無料でもらった数」(0 未満は 0)× その種類の値段。無料でもらった数 = 初期の数 + `debutsGranted` の面の `debut` の数の合計。
  - 星・クリア・`debutsGranted`・品物(`goods`)・見た目・実験室・自作の問題・学ぶは残す。
- version 1〜3 は、今の移し替えのあとに上の 4 → 5 を通す(今のやり方の結果と矛盾しない形でよい)。
- version 5 の `hand` は、正しいキーだけを重複なしで残す(在庫にないキーも、手持ちの並びとしては残してよい。置けるかは在庫で決まる)。

### 通しのテスト
- `playthrough.test.ts` の買い物は 0。残りのコイン = 報酬: 星を全部取る進行は 3535、クリアの星だけは 2525、練習の面を飛ばすと 3290・2350(報酬の数字は変わらない。違ったら止めて確認する)。
- 代わりに、次の 3 つの進め方で「各面に入った時点(`enterStage` のあと)で、想定解の品物(固定部品を除く)がすべて在庫にある」ことを確かめる: 並びどおり、練習の面をすべて飛ばす、遊べる範囲で 1 面ずつ飛ばす(今の通しのテストにある飛ばし方に合わせてよい)。
- 想定解が `placeableItemCount` の範囲に収まること(今のテストにあれば残す)。

### 文書
- `docs/arch/game.md` 7 節: 経済の決まり・セーブデータの型・7.1 の関数一覧・移し替えを今の形に書き直す(経緯は書かない)。
- `docs/architecture.md` 10 節「ショップの品物」の「部品が買えずに詰まない」を、部品を売らなくなった形に直す。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] 在庫(初期・`debut`・クリアした種類の全部の値・全開放)と手持ちの出し入れ、`placeableItemCount` のテストがある
- [ ] version 4 のセーブの移し替えのテストがある(買った分だけコインに戻り、無料の分は戻らない。手持ちに全部出る)
- [ ] 通しのテストが上の数字で通り、各面に入った時点で想定解の品物が在庫にあることを確かめている
- [ ] 全 101 面の想定解のテストの数字が変わらない

## 対象外
- トレイ・交換・ショップの画面(T241)。このチケットでは、画面が今の見た目のまま一時的に崩れてもよいが、型とテストは通す
- 部品の値段・報酬の数字、品物(`goods`)
- 実験室・自作の問題・単元の面の分岐

## 実装メモ
- `src/game/stock.ts` を新設(在庫・手持ち・`fitBoardToStock`)。`priceOf`・`debutStageOf` は economy.ts へ移し progress.ts から再 export。`placeableItemCount` は progress.ts に残した。キーの全部は `CATALOG` の候補だけ(実験室だけのコンデンサ 1 nF〜は在庫に入れない。初期・debut の品物は別)。
- v4 の移し替えは、正しくないキーを捨てる(個数が壊れていれば従来どおり不正)。通しのテストは 3535・2525・3290・2350 でそのまま通り、各面に入った時点の在庫を確かめる。
- 画面は `src/ui/handBridge.ts` のつなぎ(旧 `ownedCount` = 手持ちにあれば 1、`buy`/`sell` = 手持ちに出す・しまう、`isPurchasable` = 在庫)。T241 で消す。`trayItems` は allowedValues のある種類で「使える値 ∩ 在庫」、ほかは手持ち。交換の `buy` は在庫から手持ちに出して交換(コインは見ない)。
- T241 が触る UI のテスト(placement・trayModel・swapModel・shopModel・state)は、つなぎの動きに合わせて直してある。画面は崩れていてよい。

