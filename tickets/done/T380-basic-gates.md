# T380: 論理の面を基本ゲートで組めるようにする(id 149・68・131・70・71 = ステージ 82〜86)

## 目的
AND・OR・NOT を部品として先に使えるようにし、NAND だけで組ませていた面を作り直す(全 146 面)。

## 読むもの
- `docs/spec/3.75-basics-and-ics.md` の「並び」「面」「誤差」(対象の 5 面)「初登場と経済」「解説と学ぶ」
- `docs/architecture.md` 10 節「面とセーブ」
- `src/game/economy.ts` の `PART_DEBUT_STAGE`・`PART_UNLOCK_STAGE`、`src/stages/gateStages.test.ts`・`moreLogicStages.test.ts`

## 作るもの
- `stage149.json` を `index.ts`・`worlds.ts` に入れる。`docs/spec/3.75-stages/` の `stage68`・`131`・`70`・`71` を `src/stages/data/` へ上書きし、写した 4 つをそのフォルダから消す
- `economy.ts`: `gateAnd`・`gateOr`・`gateNot` の初登場を 149 に、`PART_UNLOCK_STAGE` は `gateNor: 149` だけにする
- `world8.json` から 68・131・70・71 の解説を消し(残すと、なくなった部品を指すので全部の解説が読めなくなる)、`EXPLAIN_PENDING = [149, 68, 131, 70, 71]` を置く。`world8.test.ts` の 68・131・70・71 の部分も消す(T381 が書き直す)
- 学ぶの `c10-gates` の `stages` を `[149, 68, 70, 71]` にする
- テストを書き直す: 想定解が合格・警告なし、仕様の「誤差」の組み方と誤差、「合格(別解)」の 2 つ、部品を置く順を変えても合格
- 期待値を直すテスト(試作で落ちたもの): `playthrough.test.ts`(146 面。星全部 **5110**・クリアのみ **3650**・練習なし **4865 / 3475**)、`allStages`・`stages`・`worlds`・`progress`・`worldNav`・`labExamplesFilter`、T378 と同じ表示の番号のファイル、`gateFamily.test.ts`(開放は 68 → 149)、`gateStages.test.ts`(68 の `debut` は NAND 1 個)、`partCards.test.ts`、`timingModel.test.ts`(ピンを立てる点の座標)、`fixtures.movable.test.ts`(149 は電源も OUT も動かせない)

## 受け入れ基準
- [x] `npm run check` が通る
- [x] `npm run stages` で 146 面。番号が仕様の「並び」の下の一覧と同じ
- [x] プレビューで 5 面を開き、想定解を組んで合格する。149 で「新登場」の部品カードが AND・OR・NOT の分だけ出る。盤の札・配線が読める
- [x] 手持ちのない状態から順に進めて、68 で OR が使える(149 をクリアしていれば)

## 対象外
- 解説(T381)、id 69・132・133

## 実装メモ

- 部品カード: 受け入れ基準どおり AND・OR・NOT の 3 枚にした(それまでの「最初の 1 つ」を `debutCardTypes` に変え、閉じると次が開く。複数種類の初登場は id 149 だけ)。
- テストは `stages/basicGates.test.ts` にまとめた(68・70・71・131 の通らない組み方は `gateStages`・`moreLogicStages` から移した)。誤差はすべて仕様の値と一致。
- `npm run check` は最後は全部合格(3978 件)。負荷が高いと `explain.test.ts` の id 111 だけ 5 秒の時間切れになることがあり、変更前の a886c50 でも起きる(単独 2 秒)。直していない。
- 信号源の札どうしの重なり(id 131・71)は盤の配置が前と同じで、直していない。
