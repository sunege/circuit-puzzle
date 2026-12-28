# T378: 基本の 3 面を入れる(id 146〜148 = ステージ 21・44・49)

## 目的
結合コンデンサ・反転増幅・コンパレータの単体の面を、応用の面の前に並べる(全 145 面)。

## 読むもの
- `docs/spec/3.75-basics-and-ics.md` の「並び」「面」「誤差」(146〜148 の行)「初登場と経済」の表
- `docs/architecture.md` 10 節「面とセーブ」
- `src/stages/worlds.ts`・`src/stages/index.ts`・`src/stages/moreStages*.test.ts` のうち 1 つ(テストの形の前例)

## 作るもの
- `stage146.json`〜`stage148.json` を `index.ts` に足し、`worlds.ts` のワールド 2・5 を仕様の並びにする(ワールド 8 は T380)
- 新しいテスト: 想定解が合格・警告なし、仕様の「誤差」の組み方が不合格(相対 1 % で誤差を確かめる)、148 の「2 本とも 4.7 kΩ」は合格
- 番号・件数・並びの期待値を直す。**判定・許容・盤を変えて通さない**。試作で落ちたのは次のファイル:
  - 件数・経済: `src/e2e/playthrough.test.ts`(145 面。星全部 **5075**・クリアのみ **3625**・練習なし **4830 / 3450**。「飛ばせない面」の例は 27 → **147**。オペアンプの初登場 id 26 の次が 147 になるため)、`src/stages/` の `allStages`・`stages`(id は 148 まで。「存在しない面」は 149)・`worlds`、`src/game/progress.test.ts`
  - 表示の番号: `src/stages/` の `adapterStages`・`adapterRegulatorStages`・`ampStages2`・`bbdStage`・`cmosStages`・`gateStages`・`logicStages`・`transformerStages`、`src/ui/worldNav.test.ts`、`src/game/labExamplesFilter.test.ts`
  - `fixtures.movable.test.ts`: 146・147 は電源も OUT も動かせる、148 は電源だけ動かせる(OUT は固定の配線の端)
- `explain.test.ts` に `EXPLAIN_PENDING = [146, 147, 148]` を置く(形は `tickets/done` か `tickets/` の T365 の実装メモ。一覧の面は解説なしを許し、解説ができたら落ちる)
- 学ぶの第 7 章 `c7-inv` の `stages` を `[147, 27]` にする
- 文書: 今の説明の「142 面」を直す(`docs/arch/`・`docs/architecture.md`・README)。過去のフェーズの記録は直さない

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] `npm run stages` で 145 面。id 146 = 21、147 = 44、148 = 49、129 = 50
- [ ] プレビューで 3 面を開き、想定解を組んで合格する。目標の文・ヒント・盤の札が読める。148 は LED が光る

## 対象外
- 解説(T379)、id 149 と論理の面(T380)

## 実装メモ

- 盤・数値・文は変えていない。誤差は `src/stages/basicStages3.test.ts`(相対 1 %)で守る
- 仕様の 148「分圧なしで直結 0.4554」は、入力を OUT へ直結する組み方(オペアンプも分圧もなし。実測 0.4554)だった
- `src/learn/explain.test.ts` の `EXPLAIN_PENDING = [146, 147, 148]` は T379 で消す(解説がない間は「想定解」のシートが出る)

