# T31: 値ごとの手持ち(ロジックとデータ)

## 目的
今は抵抗やコンデンサを置いてからスライダで値を自由に変えられるので、テスターを見ながらスライダを動かすだけで解けてしまう。**素子を「値ごとの品物」として持ち、ショップで好きな値を買う**方式に変える。このチケットはデータとロジック(DOM なし)だけを作る。トレイ・ショップの画面は T32・T33。

## 読むもの
- `docs/spec.md` の「ゲームループと経済」「素子仕様」
- `docs/architecture.md` の 5.3・5.4・6・7・7.1・10(「第 2 回の改善」の節)
- `src/board/catalog.ts`、`src/board/eseries.ts`、`src/board/model.ts`(`validateBoard`)、`src/game/economy.ts`、`src/game/progress.ts`、`src/game/save.ts`、`src/stages/types.ts`、`src/stages/validate.ts`、`src/stages/data/stage01〜10.json`、`src/e2e/playthrough.test.ts`
- 呼び出し側(コンパイルを通すためだけに触る): `src/ui/placement.ts`、`src/ui/tray.ts`、`src/ui/screens/shop.ts`、`src/ui/state.ts`(`grantedMessage` など)

## 仕様
- **品物のキー**(`src/board/items.ts`、純粋)
  - `type ItemKey = string`。値を持つ種類(battery / resistor / capacitor)は `` `${type}:${String(value)}` ``(例 `resistor:10000`、`capacitor:0.0001`、`battery:1.5`)。値を持たない種類は `type` だけ(例 `switch`)。
  - value は必ず候補リスト(`RESISTOR_VALUES` など)の要素そのもの。`String` と `Number` の往復で同じ数に戻る。
  - `itemKey(type, value?)`、`parseItemKey(key) → { type, value? } | null`(種類が不明・値が候補にない・値の要らない種類に値がある、は null)、`partItemKey(part: PlacedPart)`、`itemLabel(key)`(「抵抗 10 kΩ」「スイッチ」。`formatValue` は `src/ui/format.ts` にあるので、値の書式の関数を board 側へ移すか、同じ書式の小さな関数を items.ts に置く。どちらでもよいが、UI の表示と一致させること)。
- **SaveData version 4**
  - `inventory: Record<ItemKey, number>`(0 の項目は消してよい)。
  - version 1〜3 からの移行: **古い手持ちはすべて、`PRICES` の値段でコインに換えて返す**。手持ちは新しい初期の詰め合わせ(`INITIAL_INVENTORY`)にし、`debutsGranted` を空にする(面に入り直すと新しい支給をもう一度受け取る)。コイン・星・クリア・`lastBoard` は残す(version 1・2 の `lastBoard` は T29 のとおり捨てる)。
  - 保存キーは変えない。書き出し・読み込み(`importSave`)も version 4 を受け付け、古い版は同じ移行を通す。
- **経済の定数**(`economy.ts`)
  - `PRICES` は種類ごとのまま(値によらず同じ値段)。`SELL_RATE = 1.0` のまま(同額で売り戻せる)。
  - `INITIAL_INVENTORY: Record<ItemKey, number>` = 電池 1.5 V ×1、電池 9 V ×1、抵抗 1 kΩ ×2、2 kΩ ×1、10 kΩ ×1、20 kΩ ×1。
- **ステージデータ**
  - `debut` のキーを ItemKey にする(`StageDef.debut?: Record<ItemKey, number>`)。
    - 面 3: `resistor:1800` ×2(今の `allowedValues.resistor: [1800]` はそのまま残す)
    - 面 5: `switch` ×1 / 面 6: `capacitor:0.00001`・`capacitor:0.0001`・`capacitor:0.001` 各 ×1 / 面 7: `spdt` ×1 / 面 8: `diode` ×1
  - **電圧を指定している面(2〜7)は、電池を面の固定部品(`fixedParts`、`fixed: true`)にする**。値は今の `allowedValues.battery` の値(面 2〜5 は 9 V、面 6・7 は 5 V)。`limits.battery` と `allowedValues.battery` は消す。`reference` から電池を除き、配線は固定の電池の端子につなぐ。固定部品は部品数とコストに数えない(`boardCost` は今もそう)。面 1 の電池は今のまま(手持ちから選ぶ)。
  - 目標波形が変わらないこと(電池の電圧と回路が同じなので変わらないはず)を `stages.test.ts` で確かめる。`referenceCost` は電池の 10 コインぶん下がる。
- **進行のロジック**(`progress.ts`。すべて純粋)
  - `ownedCount(save, key)`。
  - `enterStage`: `debut` を ItemKey で足す。`granted` も `Record<ItemKey, number>`。
  - `isPurchasable(save, key)`: 種類の初登場の面をクリア済み、値段がある、キーが正しい(`parseItemKey` が null でない)。
  - `buy(save, key)` / `sell(save, key)`: 1 個ずつ。今と同じ例外の条件。
  - 置ける数: 面の上限は**種類ごと**、手持ちは**品物ごと**。`placeableItemCount(save, stage, board, key)` = min(種類の上限 − 盤上のその種類の数, 手持ちのその品物 − 盤上のその品物の数)、下限 0。固定部品は数えない。`allowedValues` に入っていない値の品物は 0。
  - `fitBoardToInventory(save, stage, board)`: 品物ごとの手持ちと種類ごとの上限の両方を超える部品を後ろから外す(固定部品・配線は残す)。
  - 古い `placeableCount(save, stage, type, placed)` は、UI が T32 で置き換えるまでの互換として残してよい(その種類の品物の手持ちの合計で計算)。残すならコメントで T32 で消すと書く。
- **e2e**(`playthrough.test.ts`)
  - 想定解の部品を品物のキーで数え、足りない品物をその場で買って進める形に書き換える。
  - 期待: 報酬だけで全面をクリアでき、コインは 0 以上。買う必要があるのは面 4(3 kΩ ×1)と面 10(ダイオード ×3、330 µF ×1)だけ。**そうならなければ、数値を変えずに実測を実装メモに書いて止める**。
- **UI はコンパイルが通る最小の変更だけ**。値ごとのトレイ・ショップの画面は T32・T33 で作るので、ここでは今の画面が壊れずに動けばよい(例: ショップは今の「種類ごとの 買う/売る」を、既定の値の品物を売り買いする形にしておく)。
- architecture.md の 5.3・5.4・6・7・7.1 を更新する(`items.ts`、SaveData v4、移行、`placeableItemCount`)。

## 受け入れ基準
- [x] `items.ts` のテスト: キーの往復、不正なキーが null、全候補値で往復が一致
- [x] 移行のテスト: version 2 の `{ coins: 10, inventory: { resistor: 3, switch: 1 } }` を読むと、コイン 10 + 15 + 20 = 45、手持ちが初期の詰め合わせ、`debutsGranted` が空
- [x] 置ける数のテスト: 手持ち 1 kΩ ×2 で面の上限 2 のとき、1 kΩ を 1 本置くと 1 kΩ はあと 1、2 本置くと抵抗はどの値も 0
- [x] 面 2〜7 の電池が固定部品になり、全面の想定解が合格し、抜け道が通らない
- [x] e2e が上の期待どおりに通る
- [x] `npm run check` と `npm run build` が成功し、プレビューで面 1〜2 が今までどおり遊べる

## 対象外
- トレイ・操作パネル・ショップの画面(T32・T33)
- 値によって値段を変えること(値段は種類ごと)

## 実装メモ
- `items.ts` に `formatValue` を移し `ui/format.ts` は再エクスポート。`parseItemKey` は置ける種類だけを品物とみなす(acSource・ammeter は null)。`defaultItemKey` と `ownedTypeCount`・`priceOf`(export)を足した。
- 面 2〜7 の固定の電池は id `b1`・(6,8) rot 90。参照コストは面 1〜5 で 10/10/10/15/30。e2e は期待どおり(買うのは面 4 の 3 kΩ ×1、面 10 のダイオード ×3・330 µF ×1)。
- 暫定 UI: トレイは互換の `placeableCount`(種類の合計)で数え、値はスライダで自由に変えられる。そのため手持ちにない値で組んだ盤面は、面に入り直すと `fitBoardToInventory` で外れる(T32 で解消)。
- ショップは種類ごとに既定値の品物(電池 9 V・抵抗 1 kΩ・コンデンサ 10 µF)を売り買いする暫定。ステージカードの「新登場」は初登場の種類だけ出す。
- 移行では古い手持ちを全部コインに換えるので、既存プレイヤーは初期分(電池・抵抗 2 = 20 コイン)も上乗せされる(仕様どおり)。
