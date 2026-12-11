# T264: 部品セットを「種類ごとの数 + 使える値」にする

## 目的
ゲート 57 の前のユーザーの要望(2026-12-09)。T258 の部品セットは値ごとに個数を決めていたため、10 kΩ と 20 kΩ が 1 個ずつのとき、置いた 10 kΩ を 20 kΩ に替えるには先に 20 kΩ を消すか別の値にする必要があり、交換が手間だった。**値ごとの個数をやめ、種類ごとの数と使える値の一覧**にする(`docs/spec.md` の「部品セットの面(フェーズ 3.50)」)。

## 決めたこと(管理者)
- **面の定義**: `StageDef.kit?: Partial<Record<PartType, KitEntry>>`、`KitEntry = { count: number; values?: number[] }`。
  - `count` は正の整数(その種類を置ける数)。値のある種類(`isValuedType`)は `values` が必須(空でない・重複なし。保存は小さい順に並べ直してよい)。値のない種類は `values` を書けない。
  - JSON の例: `"kit": { "resistor": { "count": 4, "values": [470, 1800, 4700] }, "diode": { "count": 5 } }`
  - `limits`・`allowedValues`・`lab`・`custom`・`lesson` と同時に書けないのは今のまま。
  - `validateStage`: `reference` の固定でない部品を種類ごとに数えて `count` を超えれば拒否、値が `values` になければ拒否(`想定解が部品セットに収まりません: <種類または品物>`)。
- **盤の検査**: `constraintsOf` の `limits` = 種類ごとの `count`、`allowedValues` = 種類ごとの `values`。`BoardConstraints.kit` と `board/kitIssues.ts` はやめ、`validateBoard` の今の上限・使える値の検査に任せる。
- **置ける数**: `placeableItemCount(save, stage, board, key)` = その品物の種類が部品セットにあり、値が `values` にあれば(値のない種類は種類があれば)`count` − 盤上の固定でない同じ種類の数(下限 0)。ないものは 0。在庫と ★ は見ない(今のまま)。
- **交換と値を選ぶ**: タブなしの 1 段で `values` を小さい順に並べるのは今のまま。**値のチップに「残り n」「残りなし」は出さない**。今の値は「いま」、ほかはすべて押せて替わる(替えても数は変わらない)。まとまり(NPN・PNP など)の種類のチップは、行き先の種類が `count` に達していれば押せない(下段は今の制限のある面と同じ「上限」などの文でよい)。
  - 置いた直後の「値を選ぶ」は `values` が 2 つ以上なら開く(今のまま)。
  - ◀ ▶ は `values` の中で隣へ動く(残りを見ない)。
  - `defaultPlaceKey`: 最後に使った値が `values` にあればそれ、なければ `values` の最小。
- **トレイ**: 部品セットの種類だけ、右肩は「盤上/count」(今のまま)。値は `values`。
- **貼り付け**: 種類ごとの「貼る数 ≤ count − 盤上」と、値が `values` にあることを調べ、だめなら全体を断る(文は今の制限のある面と同じ形でよい)。
- **`fitBoardToStock`**: `values` にない値の部品と、種類の数を超えた部品を後ろから外す(固定部品・配線は残す)。
- **詳細の一覧**(`kitLines`): 種類ごとに 1 行。値のある種類は `抵抗 × 4(470 Ω・1.8 kΩ・4.7 kΩ)`、値のない種類は `ダイオード × 5`。種類は `CATALOG` の並び、値は小さい順、書き方はトレイと同じ。
- **値の離し方**: `kitSpacingProblem(kit)` は `values` を見る(決まりは今のまま)。
- `kit.ts` の関数は新しい形に合わせて整理する(要らなくなった `kitRemaining`・`kitOverflow`・`placedByKey` などは消してよい)。`kitFixture.ts` の `kitStage54` も新しい形にする。

### 面 1〜20 のデータの書き換え
今の値ごとの `kit` を機械的に変える: `count` = その種類の個数の合計、`values` = その種類の値の一覧。たとえば id 3 の `{ "resistor:1800": 2, "resistor:470": 1, "resistor:4700": 1 }` は `{ "resistor": { "count": 4, "values": [470, 1800, 4700] } }`、id 10 の `diode: 5` は `{ "diode": { "count": 5 } }`。中身は変えない。

### 値の入れ替えのテスト(`kitSwap.test.ts`)
- 「残りのある値だけ」の条件をやめ、想定解の値のある固定でない部品を、`values` の別の値に 1 つ替えた盤を全部試す。
- 管理者の試作では、面 1〜20 で 61 通りを試し、合格したのは **id 10「ボス: きれいな直流」の `p6` を 330 µF → 1000 µF** だけ(1000 µF を 2 個並べる、より強い平滑の別解)。これを `KIT_SWAP_EXCEPTIONS` に `{ 10: ['p6:capacitor:0.001'] }` として入れる(書き方は今のテストの形に合わせる)。

## 読むもの
- `docs/spec.md` の「部品セットの面(フェーズ 3.50)」
- `tickets/done/T258-stage-kit.md`・`tickets/done/T259-kit-worlds-1-2.md` の「実装メモ」
- `docs/arch/stages.md` の 6 節、`docs/arch/game.md` の 7 節、`docs/arch/ui-shop.md` のトレイ・交換、`docs/arch/ui-board.md` の「置いた直後の値の選択」の部品セットの所
- T258 で触ったファイル(`git show --stat 5f809c2` で一覧が出る)と、`src/stages/kitSwap.test.ts`・`src/stages/kitFixture.ts`

## 作るもの
- 上の型・検証・盤の検査・置ける数・交換・◀ ▶・トレイ・貼り付け・`fitBoardToStock`・`kitLines`・`kitSpacingProblem` の変更と、面 1〜20 の JSON の書き換え。
- テスト: T258・T259 のテストを新しい形に直す。足すもの: 10 kΩ・20 kΩ を置いた盤で 10 kΩ を 20 kΩ に替えられる(`swapChoice` が押せる・`validateBoard` が問題なし)こと、`count` を超えると置けない・貼れないこと、`values` にない値を断ること、`kitLines` の 2 つの書き方。
- 文書: `docs/arch/` の部品セットの所を今の形に直す(経緯は書かない)。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下(前から超えている `stages.test.ts` は増やさない)
- [ ] 面 1〜20 の `kit` が新しい形で、中身は機械的な変換のとおり
- [ ] `kitSwap.test.ts` が例外 1 つ(id 10 の `p6`)で通る
- [ ] プレビュー(スマホ幅 375 px、保存の `lastBoard` に注意。確かめたら保存を戻す): 面 5(id 3)で抵抗を 2 本置き、1 本を 470 Ω、もう 1 本を 4.7 kΩ にしてから、470 Ω を 4.7 kΩ に替えられる(「値を選ぶ」に「残り」の文が出ない)。トレイの右肩が「2/4」。「詳細」に「抵抗 × 4(470 Ω・1.8 kΩ・4.7 kΩ)」。スクショ 1 枚

## 対象外
- 面 1〜20 の部品セットの中身の変更
- ワールド 3 以降の面(T260〜T263)

## 実装メモ
- `kit` は種類 → `{ count, values? }`。`kit.ts` に `kitHasItem`・`kitPlaced`・`kitTypeValues`・`kitMisfits` を足し、`kitRemaining` は「count − 盤上の同じ種類」の意味に変えた(`kitOverflow`・`placedByKey`・`board/kitIssues.ts`・`BoardConstraints.kit` は削除)。
- `SwapChoice` の `left` を廃止。まとまりの種類のチップは、行き先が count に達していれば「上限」で押せない。
- 面 1〜20 の JSON は機械変換のみ(中身は同じ)。`kitSwap.test.ts` の例外は id 10 の `p6:capacitor:0.001` の 1 つだけで通った。`kitFixture.ts` の `kitStage54(extra)` は引数の形(品物のキー → 個数)のまま内部で新しい形に直す。
- 確認: `npm run check` 234 ファイル・2355 テスト合格。プレビュー(375 px)で面 5(id 3)の 470 Ω → 4.7 kΩ の交換・トレイ「2/4」・詳細の「抵抗 × 4(470 Ω・1.8 kΩ・4.7 kΩ)」を確認、保存は戻した。
