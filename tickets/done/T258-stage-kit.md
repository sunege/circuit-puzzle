# T258: 部品セットの仕組み

## 目的
ユーザーの要望(2026-12-08)。自由に部品を置ける面が多く、値がぴったり合わないと解けない・トランジスタの増幅でバイアスと抵抗の釣り合いを探すのが難しすぎた。自由に置けるのは実験室だけにし、パズルの面は**値まで決めた部品の組(部品セット)**を渡す(`docs/spec.md` の「部品セットの面(フェーズ 3.50)」)。

このチケットは仕組みだけを作る。各面の部品セットのデータは T259〜T263 で入れる(このチケットでは面の JSON を変えない)。

## 決めたこと(管理者)
- **面の定義**: `StageDef.kit?: Record<ItemKey, number>`(品物のキー → 個数。正の整数)。品物のキーは `parseItemKey` が通るもの(値のない種類は種類名、例 `"npn"`・`"diode"`。値のある種類は `"resistor:10000"` のような今の形)。
  - `kit` のある面を**部品セットの面**と呼ぶ。`isKitStage(stage)`(`types.ts`)。
  - `kit` は `limits`・`allowedValues` と同時に書けない。`lab`・`custom`・`lesson` とも同時に書けない(`validateStage` が拒否)。
  - `validateStage` は、`reference` の固定でない部品を `partItemKey` ごとに数え、部品セットの個数を超えれば拒否する(`想定解が部品セットに収まりません: <キー>`)。
- **上限と値**: 部品セットの面では
  - `typeLimitOf(stage, type)` = 部品セットのその種類の個数の合計(なければ 0)。
  - `constraintsOf(stage)` の `limits` は上の合計、`allowedValues` は部品セットにある値(値のある種類ごと)。さらに `BoardConstraints.kit` に部品セットを入れ、`validateBoard` が品物ごとの個数を調べる(超えたら `<部品名> <値> は部品セットに n 個までです(いま m 個)` のような文。値の書き方は今のトレイの表示に合わせる)。
- **在庫と ★ を見ない**: 部品セットの面では、置けるか・トレイに何を出すかを部品セットだけで決める(在庫・★ は見ない)。
  - `placeableItemCount(save, stage, board, key)` = 部品セットの `key` の個数 − 盤上の固定でない同じ `partItemKey` の部品の数(下限 0。部品セットにないキーは 0)。
  - `trayItems(save, stage, type)` = 部品セットのその種類の品物(値の小さい順)。`favoriteItems` は空。
  - `fitBoardToStock` は、部品セットの個数を超える部品を後ろから外す(固定部品・配線は残す)。
  - 貼り付け(`ui/board/clipboard.ts`)は、品物ごとに「貼る数 ≤ 残り」を調べ、超えたら全体を断る(今の「上限を超えます」と同じ扱い。文は `<部品名> <値> が部品セットの残りを超えます`)。
- **交換と値を選ぶ**: 部品セットの面の交換のポップアップ(置いた直後の「値を選ぶ」も同じ)は、単元の面と同じく**タブなしの 1 段**にし、その種類の部品セットの値を並べる。
  - チップの下段に「残り n」(今の値のチップは「いま」)。残り 0 の値は押せない(下段「残りなし」、title「部品セットに残っていません」)。押すと替わる(今の部品が 1 個戻り、選んだ値が 1 個減る)。
  - まとまり(NPN・PNP・FET など)の種類のチップも、部品セットにある種類だけを出し、残り 0 なら押せない。
  - 置いた直後の「値を選ぶ」は、その種類の部品セットの値が 2 つ以上あれば開く。
  - **◀ ▶**(`stepValueKey`): その種類の部品セットの値のうち、今の値と残りのある値の中で隣へ動く。
  - `defaultPlaceKey`: 最後に使った値(残りがあれば)→ 部品セットのその種類の値の小さい順で最初に残りのあるもの。
- **トレイ**: 種類のボタンの右肩は今の制限のある面と同じ「盤上/上限」(`tabCountText`)。部品セットにない種類のボタンは出さない(今の `limits` に書いていない種類と同じ)。
- **部品セットの一覧**: 目標の「詳細」のシート(`play.ts` の `openGoal`)の目標文の下に「この面の部品」と見出しを付けて、部品セットを 1 行ずつ「抵抗 10 kΩ × 2」のように出す(種類は `CATALOG` の並び、値は小さい順。値の書き方はトレイと同じ)。純粋な部分は `kitLines(stage): string[]` のような関数にしてテストする。
- **値の離し方の検査**: `kitSpacingProblem(kit): string | null`(`stages/` に置く。純粋)。部品セットの中の抵抗・コンデンサ・コイルで、同じ種類の 2 つの値の比が 2 未満(誤差 1e-9 は許す)の組があれば、その組を書いた文を返す。電池・可変抵抗・可変コンデンサ・ツェナー・トランス・遅延は見ない。`allStages.test.ts` に「部品セットの面はすべて `kitSpacingProblem` が null」のテストを足す(今は部品セットの面がないので空で通る)。`validateStage` では拒否しない。
- **今のまま**: 部品セットのない面(今の 109 面、自作の問題、単元の面、実験室)の振る舞い、`debut`(在庫に入れる。実験室用)、部品代とコストの星、置き場所の印(自作の問題が使う)。

## 読むもの
- `docs/spec.md` の「ゲームループと経済」と「部品セットの面(フェーズ 3.50)」
- `docs/arch/stages.md` の 6 節(`StageDef`・面の決まり・公開関数)、`docs/arch/game.md` の 7 節(在庫・★・`placeableItemCount`・`fitBoardToStock`)、`docs/arch/ui-shop.md` のトレイ・交換、`docs/arch/ui-board.md` の「置いた直後の値の選択」
- `src/stages/types.ts`(`typeLimitOf`・`constraintsOf`・`isInventoryFree`)、`src/stages/validate.ts`・`validateParse.ts`
- `src/board/model.ts`(`BoardConstraints`・`validateBoard`)、`src/board/items.ts`
- `src/game/progress.ts`(`placeableItemCount`)、`src/game/stock.ts`(`fitBoardToStock`・`valueAllowed`)
- `src/ui/trayItems.ts`、`src/ui/trayModel.ts`、`src/ui/placement.ts`、`src/ui/swapModel.ts`、`src/ui/valueStep.ts`、`src/ui/board/swapPopover.ts`、`src/ui/board/selectionSwap.ts`、`src/ui/board/clipboard.ts`、`src/ui/screens/play.ts`(`openGoal`)
- 単元の面の交換(タブなしの 1 段)の作り: `swapModel.ts` の `lessonSwapKeys` と、それを使う所

## 作るもの

### 純粋な部分
- 上の「決めたこと」の型・関数・検証。
- テスト(`*.test.ts` を対象の隣に)。テスト用の部品セットの面は、既存の面(たとえば id 54「2 段で大きく」)を `structuredClone` して `limits`・`allowedValues` を消し、`kit` を足したものを `validateStage` に通して作る(例: 想定解の品物 + `"resistor:1000": 1` + `"capacitor:0.000001": 1`)。
  - `validateStage`: `kit` と `limits` の同時指定・正でない個数・不正なキー・想定解が収まらない部品セットを拒否する
  - `typeLimitOf`・`constraintsOf`・`validateBoard`(品物ごとの個数を超えると問題になる)
  - `placeableItemCount`・`trayItems`・`fitBoardToStock`(在庫が空のセーブでも部品セットの品物が置ける・超えた分は外れる)
  - `swapChoice`(残り 0 は押せない)・`stepValueKey`(部品セットの値の中だけで動く)・`defaultPlaceKey`
  - 貼り付けが部品セットの残りを超えると断ること
  - `kitSpacingProblem`(10 kΩ と 4.7 kΩ は通り、10 kΩ と 6.8 kΩ は問題になる)・`kitLines`
  - 部品セットの面の想定解が `evaluateBoard` で合格すること(上のテスト用の面で)

### 画面
- 交換のポップアップ・置いた直後の「値を選ぶ」・◀ ▶・トレイ・「詳細」のシートを上のとおりにする。

### 文書
- `docs/arch/stages.md` の `StageDef` に `kit` と、面の決まりに「部品セットの面」を足す(`typeLimitOf` を読む決まりも)。`docs/arch/game.md`・`ui-shop.md`・`ui-board.md` の該当する所も今の状態に直す(経緯は書かない)。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] 上のテストがある
- [ ] 今の 109 面・自作の問題・単元の面・実験室の振る舞いが変わらない(既存のテストがそのまま通る)
- [ ] プレビューで確かめる: 開発中だけの方法で部品セットの面を 1 つ作って開く(例: 一時的に id 54 の JSON に `kit` を入れ、`limits` を消してプレビューし、**確かめたら元に戻す**。保存の `lastBoard` に注意)。
  - トレイに部品セットの種類だけが出て、右肩が「盤上/上限」になる
  - 抵抗を置くと「値を選ぶ」がタブなしの 1 段で開き、部品セットの値と「残り n」が出る。全部置いた値は「残りなし」で押せない
  - ◀ ▶ が部品セットの値の中だけで動く
  - 「詳細」に「この面の部品」の一覧が出る
  - スマホ幅(375 px)でポップアップと詳細のシートが崩れない(スクショ 1 枚)
- [ ] 確かめたあと、面の JSON が元のまま(`git diff src/stages/data` が空)

## 対象外
- 各面の部品セットのデータ・置き場所の印の削除・固定部品の付け替え(T259〜T263)
- 自作の問題で部品セットを作れるようにすること
- 部品セットをトレイの上に常に一覧で見せる UI(要るかはゲートで決める)

## 実装メモ
- `stages/kit.ts`(純粋な計算)・`board/kitIssues.ts`(`validateBoard` 用。`model.ts` が 400 行に収まるよう分けた)・`stages/kitFixture.ts`(テスト用の面 `kitStage54`)を新設。`isInventoryFree` は変えず、各分岐が `stage.kit` を別に見る。
- 交換の 1 段は単元の面の `lessonSwapKeys` を使い、`createSwapOwned` に `flat`(桁のタブに分けない)を足した(部品セットの値が少ないので全部を 1 段に)。
- `SwapChoice` の swap に `left`(残り個数)を足し、`swapChipInfo` が「残り n」を出す。◀ ▶ は `stepKeys` の kit 分岐で、今の値と残りのある値だけ。
- プレビューは id 54 に `kit`(想定解 + 1 kΩ・1 µF)を一時的に入れて確かめ、`git checkout` で戻した(`git diff src/stages/data` は空)。セーブは元に戻した。
- 次のチケット(T259〜)は面の JSON の `kit` を書き、`limits`・`allowedValues`・`slots`・`debut` 以外の整理をする。`kitSpacingProblem` は `allStages.test.ts` が全部品セットの面で確かめる。
