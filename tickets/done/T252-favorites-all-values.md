# T252: ★ お気に入りと「すべての値」

## 目的
ユーザーの要望(2026-12-06)。今のパズルの面では、値を選べるのが「手持ち」に出した値だけで、ほかの値は「在庫から選ぶ」か「＋ 在庫」を開かないと出せない。試行錯誤で細かく値を変えたいときに手間がかかる。

そこで、値が決まっていない種類では、実験室と同じように在庫のすべての値から選べるようにする。よく使う値には ★(お気に入り)を付けて、★ だけに絞り込めるようにする。「手持ち」という考えはなくし、★ に置き換える。★ はパズルと実験室で共通にする。

## 決めたこと(管理者)
- **★ お気に入り**: セーブの `hand` を `favorites: ItemKey[]`(付けた順・重複なし)に替える。パズル・実験室・自作の問題で共通。
  - 今の手持ちは、そのまま ★ に移す。初登場の面に初めて入ったときに `debut` の品物を足すのも今のまま(`hand` → `favorites`)。こうしておくと、初めの面の ★ に 1 kΩ などが並び、121 個の抵抗の格子を最初から見せずに済む。
- **並べる値**: 値が決まっていない種類(`allowedValues` がない種類)は、トレイ・交換・置いた直後の「値を選ぶ」で、**在庫のすべての値**から選べる(`trayItems` = `stockKeys`)。
  - 置ける・置けないは今までどおり在庫で決まる(★ かどうかは見ない)。
  - 値が決まっている種類(id 1・3・72〜75・79)・単元の面・まとまり(トランジスタの種類)の選び方は今のまま。
- **交換のポップアップ**(置いた直後の「値を選ぶ」も同じ):
  - 上に 2 つのタブ「★ お気に入り」「すべて」を出す(`aria-pressed`)。
  - **★ お気に入り**: その種類の ★ の値(面で使えて在庫にあるもの。値の小さい順)と今の値のチップ 1 段。押すと交換する。★ がなければ「★ はまだありません。「★ を編集」で付けられます」と出す。
  - **すべて**: 在庫の全部の値の格子(今の「在庫から選ぶ」)。押すと**そのまま交換**する(手持ちに出す処理はなくなる)。★ の付いた値は、マスの下段に「★」を出す。在庫にない値は「未解放」で押せない(今のまま)。パズルでは部品代の行 `.stock-cost` も出す。
  - **★ を編集**: ★ のタブにボタンを置き、今の「手持ちを整える」の格子(マスのトグル)を開く。トグルは ★ を付ける・外す(下段は「★」/空)。「完了」で ★ のタブに戻る。
  - **開くタブ**: 最後に選んだタブを、アプリを開いている間だけ覚える(`ui/lastUsed.ts` に足す。セーブしない。初めは ★)。ただし、★ のタブを開くときにその種類で使える ★ が 1 つもなければ「すべて」を開く。
  - **実験室・自作の問題**: 今は格子だけを出しているが、パズルと同じ 2 つのタブにする。格子は今のまま実験室の値(コンデンサは 1 nF〜)。`parseItemKey` が通らない値(実験室だけの値など)のマスは ★ を付けられない(★ を編集の格子で押せず、title「★ を付けられない値です」)。
- **置いた直後の「値を選ぶ」**: 値のある種類で、「すべて」に並ぶ値が 2 つ以上あれば開く(今は「手持ちが 2 つ以上」)。
- **置くときの値**(`defaultPlaceKey`): 最後に使った値 → ★ の値(小さい順で最初に置けるもの)→ 種類の既定の値(`defaultItemKey`)→ 置ける最初の値。パズルと実験室で同じにする。
- **トレイ**: 「＋ 在庫」のボタンと、理由の「手持ちなし」(`hand`)をなくす。在庫に値が 1 つでもあれば、その種類のボタンは押せる。`trayStock.ts` のポップアップは使わなくなるので消す(格子のトグルの中身 `stockChipInfo` は ★ を編集で使うので、名前と文を ★ 向けに直して残してよい)。

## 読むもの
- `docs/spec.md` の「ゲームループと経済」(19〜26 行)・「在庫と手持ち(フェーズ 3.46)」・「試行錯誤しやすく(フェーズ 3.49)」・UI/UX の「値の変更」「トレイ」
- `docs/arch/game.md` の 7 節(在庫と手持ち・`SaveData`・セーブの移し替え)、`docs/arch/ui-shop.md` のトレイ・`valueGrid`、`docs/arch/ui-board.md` の「置いた直後の値の選択」
- `src/game/progress.ts`(`SaveData`・`enterStage`)、`src/game/save.ts`、`src/game/stock.ts`
- `src/ui/trayItems.ts`、`src/ui/swapModel.ts`、`src/ui/placement.ts`、`src/ui/trayModel.ts`、`src/ui/trayStockModel.ts`、`src/ui/trayStock.ts`、`src/ui/tray.ts`、`src/ui/trayButton.ts`、`src/ui/lastUsed.ts`
- `src/ui/board/swapPopover.ts`、`src/ui/board/swapOwned.ts`、`src/ui/board/selectionSwap.ts`、`src/ui/screens/play.ts` の `toggleHand` を渡している所
- `hand` を grep して出てくるテスト(`saveMigrate.test.ts`・`stock.test.ts`・`trayModel.test.ts`・`src/e2e/playthrough.test.ts` など)

## 作るもの

### 純粋な部分
- `SaveData` を version 6 にし、`hand` を `favorites` に替える。`parseSave` は version 1〜6 を読み、返り値は常に version 6。
  - version 5 の `hand` は `favorites` に移す。version 1〜4 の移し替えは、今 `hand` に入れているものを `favorites` に入れる。
- `stock.ts`: `inHand`・`addToHand`・`removeFromHand` を `isFavorite(save, key)`・`toggleFavorite(save, key)` に替える。`toggleFavorite` は `parseItemKey` が通らないキーなら同じ save を返す。在庫は見ない(実験室の値にも付けられるように)。
- `trayItems.ts`: 値が決まっていない種類は `stockKeys(save, type)` を返す。新しく `favoriteItems(save, stage, type)`(`trayItems` のうち ★ のもの。値の小さい順)を作る。`isTrayItem` は在庫(と使える値)で決める。
- `placement.ts` の `AvailabilityReason` から `hand` を除く(`placeableItemCount` などのコメントの「手持ち」も直す)。`trayModel.ts` の `trayTypeReason` も合わせる。`defaultPlaceKey` を上の順にする。
- `swapModel.ts`: `SwapChoice` の `hand` と `stock` を 1 つにまとめる(押すとそのまま交換。名前は任意)。`handSwapKeys` は ★ のタブの並び(今の値 + `favoriteItems`)を返す関数に替える(名前は任意)。

### 画面
- `swapPopover.ts` を、上の 2 つのタブと「★ を編集」にする。`onSwap(key, fromStock)` の `fromStock` と `toggleHand` は、`toggleFavorite` を呼ぶ形に替える。
- `selectionSwap.ts`: 置いた直後に開く条件を上のとおりにする。
- `tray.ts` / `trayButton.ts`: 「＋ 在庫」と `hand` の理由を消す。
- 400 行を超えそうなら、タブの部分を `swapTabs.ts` などに分ける。

### 文書
- `docs/spec.md`: 19〜26 行の「手持ち」を ★ の説明に、「在庫と手持ち(フェーズ 3.46)」の「手持ち」「出し入れ」「交換」の 3 行に「(フェーズ 3.49 で ★ に置き換え)」と添え、UI/UX の「値の変更」「トレイ」を今の形に直す。
- `docs/arch/game.md`・`docs/arch/ui-shop.md`・`docs/arch/ui-board.md` を今の状態に直す(経緯は書かない)。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] テストがある:
  - version 5 のセーブの `hand` が `favorites` に移ること。version 4 以前の移し替えも今の結果のまま `favorites` に入ること
  - `toggleFavorite` で付け外しできること。不正なキーは変わらないこと
  - 値が決まっていない種類の `trayItems` が在庫の全部の値になること。値が決まっている面(id 3)は今のまま「使える値 ∩ 在庫」であること
  - `defaultPlaceKey` の順(最後に使った値 → ★ → 既定の値)
  - 通しのテスト(`playthrough`)が今まで通り通ること
- [ ] プレビューで確かめる(`?debug` の全開放は使わず、ふつうに進めたセーブで 1 回、全開放で 1 回):
  - 面 12(id 12)で抵抗を置くと「値を選ぶ」が開き、★ のタブに ★ の値、「すべて」に在庫の全部の値が並ぶ。「すべて」で選ぶとそのまま値が替わる
  - 「★ を編集」で付けた値が、★ のタブと、別の部品の交換の ★ のタブに出る。開き直すと、最後に選んだタブで開く
  - トレイに「＋ 在庫」がない。どの種類のボタンも、在庫があれば押せる
  - 面 3(id 3)は今まで通り、使える値だけが並ぶ
  - 実験室で ★ のタブと「すべて」が使え、パズルで付けた ★ が実験室にも出る
  - スマホ幅(375 px)で、タブ付きのポップアップが崩れない(スクショ 1 枚)

## 対象外
- 隣の値へ動かす「◀ ▶」(T253)
- 単元の面・まとまり(トランジスタの種類)の選び方
- 在庫に入る条件・部品代・コストの星

## 実装メモ
- `hand` → `favorites`(version 6)。`stock.ts` に `isFavorite`・`addFavorite`・`toggleFavorite`、`trayItems.ts` に `favoriteItems`、`swapModel.ts` に `allSwapKeys`(「すべて」の並び)・`favoriteSwapKeys`・`allSwapCount`・`swapChipInfo(choice, favorite?)`。`SwapChoice` は `current | swap | blocked`。
- 値が決まっている種類(`allowedValues`。実験室を除く)・単元の面の交換は、タブなしの 1 段(使える値 ∩ 在庫)のまま。そこでは「在庫から選ぶ」の格子(未解放の値を見せる)はなくなった。
- `trayStock.ts` は削除。`trayStockModel.ts` は `favoriteChipInfo`(★ を編集の格子)と `partCostText` だけ。`initialStockKey`・`stockGuide` は使わなくなったので消した。タブの記憶は `lastUsed.ts` の `lastSwapTab`。
- プレビュー確認済み(375 px。面 9 = id 12 のコンデンサ・抵抗、実験室)。id 3 は単体テスト(`trayItems`)で確認し、画面では見ていない。
