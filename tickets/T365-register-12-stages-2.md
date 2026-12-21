# T365: 12 面を登録して並べる・第 2 弾(id 134〜145 = ステージ 30〜139 の間)

## 目的
`src/stages/data/stage134.json`〜`stage145.json`(管理者が置いた。盤・文・数値は確かめてある)をワールドに入れ、全 142 面にする。番号のずれで落ちるテストを直す。

## 読むもの
- `docs/spec/3.72-more-stages-2.md` の「並び」「面」「解説」「経済」(誤差の節は読まなくてよい)
- `docs/architecture.md` 10 節「面とセーブ」
- `src/stages/worlds.ts`・`src/stages/index.ts`・`src/learn/explain.test.ts`
- 落ちたテストのファイル(下の一覧)だけ

## 作るもの
- `src/stages/index.ts` に 12 面を足し、`src/stages/worlds.ts` を spec の「並び」の表のとおりにする
- `src/learn/data/chapter10.json` の範囲の終わりを `[[番:139]]` にする(ワールド 8 の最後が 139 になる。ほかの章は最後の面が変わらないのでそのまま)
- `src/learn/explain.test.ts`: 解説をまだ書いていない面の一覧 `EXPLAIN_PENDING = [134, …, 145]` を置き、「全部の面に解説がある」はこの一覧の面だけを除いて確かめる(一覧にない面が抜けたら落ちる、一覧の面に解説ができたら落ちる、の両方を守る)。T367・T368 が減らし、T368 で一覧ごと消す
- 解説のない面でクリアしても画面が壊れないことを確かめる(3.71 の 1 節: 解説がなければ今までの「想定解」のシート)
- 番号・件数・並びの期待値を直す。試作で落ちたのは次のファイル(**どれも番号・件数・一覧の書き換えで済む。判定・許容・盤を変えて通さない**):
  - `src/e2e/playthrough.test.ts`(142 面。星全部 **4970**・クリアのみ **3550**・練習なし **4725 / 3375**)、`src/stages/` の `allStages`・`stages`(id 1〜47・50〜58・60〜145。「存在しない面」は 146)・`worlds`
  - 表示の番号: `src/stages/` の `adapterStages`・`adapterRegulatorStages`・`ampStages2`・`bbdStage`・`cmosStages`・`gateStages`・`logicStages`・`transformerStages`
  - `fixtures.movable.test.ts`: 電源が動かせない面 = 134・135・138・140・141、OUT などの点が動かせない面 = 136・137・138・140・141・142・144・145(試作の実測)
  - `namedPoints.test.ts`: 135 = A・B、137 = X、138 = X、140 = E・B、141 = A・P・M、142 = P・M
  - `src/game/progress.test.ts`・`src/game/labExamplesFilter.test.ts`・`src/ui/partCards.test.ts`
- 文書: 130 面と書いてある今の説明(`docs/arch/`・`docs/architecture.md`・README)を直す。過去のフェーズの記録は直さない

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] `npm run stages` で 142 面が出る。id 134 = 30、135 = 40、136 = 45、137 = 48、138 = 69、139 = 86、140 = 94、141 = 100、142 = 102、143 = 113、144 = 128、145 = 139
- [ ] プレビューの一覧で、ワールド 3・4・5・7・8・9・10・12・14・15 に新しい面が並び、題が読める。学ぶの第 10 章の紹介文の範囲が合っている

## 対象外
- 新しい面のテストと盤の見た目の確認(T366)、解説(T367・T368)、セーブデータの移行(公開前なので不要)

## 実装メモ
- 12 面を `index.ts` に登録し、`worlds.ts` を spec の並びにした。`npm run stages` は 142 面で、id 134〜145 のステージ番号は受け入れ基準どおり。第 10 章の紹介文は `[[番:139]]` まで。
- `explain.test.ts` に `EXPLAIN_PENDING`(134〜145)を置いた。一覧の面は解説なしを許し、一覧の面に解説ができたら落ちる。解説のない面は 3.71 のとおり「想定解」のシートで、`result.ts` は `explainOf` が undefined のまま動く。
- 試作の予想と違った実測(`fixtures.movable.test.ts` に特例で書いた): 135 は A・B が固定で OUT だけ動かせる。137 は電池 b1 だけ固定で v1 は動かせる、142 は電池 b1・b2 が固定で v1・v2 は動かせる。電源が動かせない面と OUT が動かせない面の残りは、チケットの一覧どおり。
- 並びが変わって、`bbdStage.test.ts` は 144 が 108 と 112 の間に入る形に直した(112・109 を遊ぶには 144 のクリアか 108 のクリアが要る)。`partCards.test.ts` は 133 の次が 139 になった。番号・件数・並びの期待値だけを直し、判定・許容・盤は変えていない。
- 画面のプレビューで 12 面の題が一覧に出る(ステージ 30 はワールド 3)ことを確かめた。
