# T267: 部品セットのトランジスタ・論理ゲートを、まとまりごとの数にする

T264 で抵抗などの「値ごとの個数」をやめ、種類ごとの数と使える値の一覧にした。同じ考えで、「交換」で仲間の種類に替えられるまとまり(`PART_FAMILIES`: トランジスタ = npn・pnp・nmos・pmos、論理ゲート = AND・OR・NOT・NAND・NOR・XOR)は、仲間の種類ごとの数をやめる。**まとまり全体の数 + 使える仲間の種類の一覧**にする(2026-12-09 の要望。例: 「NPN 1・PNP 1」→「トランジスタ × 2(NPN・PNP)」で、NPN 2 個でも PNP 2 個でもよい)。

## 読むもの

- `src/stages/kit.ts` と `kit.test.ts`・`kitAll.test.ts`・`kitFixture.ts`
- `src/stages/validateParse.ts` の `kitEntries`、`src/stages/validateCheck.ts` の部品セットの検査
- `src/stages/types.ts` の `typeLimitOf`・`constraintsOf`
- `src/board/model.ts` の `BoardConstraints`・`validateBoard`(上限の検査)
- `src/board/catalog.ts` の `PART_FAMILIES`・`familyOf`・`PART_FAMILY_LABELS`・`FAMILY_MEMBER_LABELS`
- 部品セットを読む所: `src/ui/swapModel.ts`(`swapChoice`)、`src/ui/placement.ts`、`src/ui/trayItems.ts`、`src/ui/trayModel.ts`(まとまりのボタン)、`src/ui/board/clipboard.ts`(`pasteProblem`)、`src/game/stock.ts`(`fitBoardToKit`)、`src/game/progress.ts`
- `docs/arch/stages.md` の「部品セットの面」、`docs/spec.md` の「部品セットの面(フェーズ 3.50)」

## 作るもの

### 1. 部品セットの形

- `kit` のキーに、まとまりの名前(`transistor`・`gate`)を書けるようにする。中身は `{ "count": N, "types": [...] }` にする。
  - `count` は、まとまり全体で置ける数。
  - `types` は、使える仲間の種類。空でない・重複なし・そのまとまりの仲間だけ。並びは `PART_FAMILIES` の順に直す。
- まとまりの仲間の種類(`npn` など)を、`kit` のキーに直接書くのはエラーにする(「は transistor の types に書きます」など)。
- `values` はまとまりには書けない(仲間はどれも値のない種類)。
- `Kit` の型は、キーを `PartType | PartFamily` に広げ、`KitEntry` に `types?: PartType[]` を足す。

### 2. `kit.ts` の数え方を「その種類を数える単位」で行う

ふつうの種類は種類そのもの、まとまりの仲間はまとまりを単位にする(内部の関数で求めてよい)。

- `kitTypeTotal(kit, type)`: 仲間なら、まとまりの `count`。ただし `types` にない仲間は 0。
- `kitPlaced(board, type)`: 仲間なら、盤上の固定でない、同じまとまりの部品の数の合計。
- `kitHasItem`・`kitTypeKeys`: 仲間は、`types` にあれば使える。キーは種類だけ。
- `kitRemaining`・`kitMisfits`: 上の数え方による。`kitMisfits` が数を超えたまとまりに返すのは、まとまりの名前(`transistor`)。
- `kitLimits`: 使える仲間それぞれに、まとまりの `count` を入れる。
- 新しく `kitFamilyLimits(kit): Partial<Record<PartFamily, number>>` を足す。
- `kitLines`: まとまりは 1 行にする。
  - 書き方は `トランジスタ × 2(NPN・PNP)`。ラベルは `PART_FAMILY_LABELS` と `FAMILY_MEMBER_LABELS`。
  - 仲間が 1 種類だけでも同じ形にする(`トランジスタ × 1(NPN)`)。
  - 行の並びは、まとまりの最初の仲間が `PART_TYPES` で出てくる位置にする。

### 3. 盤の検査

- `BoardConstraints` に `familyLimits?: Partial<Record<PartFamily, number>>` を足す。
- `validateBoard` は、固定でない仲間の数の合計が上限を超えたら、問題として返す。文言は `トランジスタは 2 個までです(いま 3 個)`。
- `constraintsOf` は、部品セットの面で `familyLimits` を入れる。
- 種類ごとの `limits` の検査は今のままにする。仲間それぞれの上限は、まとまりの数になる。

### 4. 部品セットを読む所を合わせる

- **交換**(`swapChoice`): 同じまとまりの別の種類へ替えても、まとまりの数は変わらない。なので `types` にあれば、いつでも `swap` にする(上限で止めない)。
- **トレイ**: まとまりのボタンなどに残りの数を出すときは、まとまりの残りを 1 回だけ出す。仲間の残りを足し合わせない。トレイで仲間を選んで置くと、まとまりの残りが減る。
- **貼り付け**(`pasteProblem`): 数える単位ごとに、「貼る数 + 盤上 ≤ count」を調べる。文言は `トランジスタが面の上限(2 個)を超えます`。
- **保存した盤の読み込み**(`fitBoardToKit`): 数える単位ごとに、超えた分を後ろから外す。
- そのほか `kitTypeTotal`・`kitPlaced` を種類ごとに数えている所があれば、同じように合わせる。

### 5. 面のデータ

面の JSON の `kit` で、仲間の種類のキーを消し、まとまりのキーに置き換える。
- `count` は、仲間の `count` の合計にする。
- `types` は、書いてあった仲間を `PART_FAMILIES` の順に並べる。
- ほかの種類の行と書式は今のまま。

次の表のとおりになる(管理者が今のデータから出したもの):

| id | 新しい kit のまとまり |
| --- | --- |
| 23・24・35・51・54・62・79 | `transistor`: 1(npn) |
| 25・57・63・64 | `transistor`: 2(npn) |
| 55・56・78・82・83・85 | `transistor`: 2(npn・pnp) |
| 58 | `transistor`: 3(npn・pnp) |
| 65 | `transistor`: 2(nmos) |
| 66 | `transistor`: 4(nmos・pmos) |
| 67 | `transistor`: 5(nmos・pmos) |
| 68 | `transistor`: 1(npn) / `gate`: 5(gateNand) |
| 69 | `transistor`: 1(npn) / `gate`: 3(gateNand) |
| 70 | `gate`: 5(gateNand・gateXor) |
| 71 | `gate`: 7(gateNand・gateXor) |
| 98 | `transistor`: 1(nmos) |
| 112 | `transistor`: 4(nmos) |

### 6. テスト

- **`kit.test.ts`**: 次を確かめる。
  - まとまりの数え方(npn 1 + pnp 1 で残り 0、npn 2 も可)。
  - `types` にない仲間は使えない。
  - `kitMisfits` がまとまりの名前を返す。
  - `kitLines` の文言。
- **`validateParse` のテスト**: 次をエラーにする。
  - 仲間の種類をキーに直接書く。
  - `types` が空、または仲間でない種類が入っている。
  - まとまりに `values` がある。
- **`validateBoard`**: `familyLimits` を超えると問題になる。
- **`swapModel`**: まとまりが上限に達していても、npn → pnp に替えられる。
- **`clipboard`**: まとまりの上限を超える貼り付けを断る。
- **`kitAll.test.ts`**: 部品セットの面に、仲間の種類のキーがないことを足す。
- **既存のテスト**(想定解の合格・`kitSwap`・`kitAll`): 通ること。通らないときは、データや数値を勝手に変えない。実測と原因を実装メモに書いて止める。

### 7. 文書

- `docs/arch/stages.md` の「部品セットの面」と `kit` の型の行
- `docs/arch/board.md` の `validateBoard`
- `docs/spec.md` の「部品セット」の項に、まとまりの数え方を 1 文足す(例: 「トランジスタ × 2(NPN・PNP)」)

## 受け入れ基準

- `npm run check` が通る。
- プレビューで、次を確かめる。
  - 面 53(id 55)の目標の詳細に「トランジスタ × 2(NPN・PNP)」と出る。
  - PNP を 2 個置ける。
  - 置いた NPN を交換で PNP に替えられる。
  - 3 個目は置けない。

## 対象外

- まとまりでない種類(ダイオードと LED など)を 1 つに数えること。
- 部品セットの中身(数・おまけ)の見直し。
- 実験室・自作の問題・故障の面(部品セットでない面)の上限。

## 実装メモ

- データ 23 面を表どおりに置き換え、スクリプトで表と照合済み(面 23・24・25・35 は 1 行の kit。他の行の書式・数値表記はそのまま)。
- `kit.ts` は内部の `unitOf`/`entryOf` で「数える単位」を決める。`kitFamilyLimits` と `BoardConstraints.familyLimits` を追加。`kitFixture.ts` も仲間をまとまりへ寄せる。
- トレイのまとまりのボタンの右肩は、部品セットの面では `groupCountText` が先頭の仲間で `tabCountText`(= まとまりの 盤上/count)を 1 回だけ出す。`typeLimitReached` も `kitPlaced` で見る。
- 仕様からの逸脱なし。既存テストは kit の形を合わせた比較(面 78・79・23)以外そのまま通った。

