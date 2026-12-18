# T340: 12 面を登録して並べる(id 122〜133 = ステージ 9〜80 の間)

## 目的
`src/stages/data/stage122.json`〜`stage133.json`(管理者が置いた。盤・文・数値は確かめてある)をワールドに入れ、全 130 面にする。番号のずれで落ちるテストを直す。

## 読むもの
- `docs/spec/3.70-more-stages.md` の「並び」「面」「経済」(誤差の節は読まなくてよい)
- `docs/architecture.md` 10 節「面とセーブ」
- `src/stages/worlds.ts`・`src/stages/index.ts`
- 落ちたテストのファイル(下の一覧)だけ

## 作るもの
- `src/stages/index.ts` に 12 面を足し、`src/stages/worlds.ts` を spec の「並び」の表のとおりにする
- `src/learn/data/chapter4.json` の範囲の終わりを `[[番:125]]` に、`chapter10.json` の範囲の終わりを `[[番:133]]` にする(足した面・動かした面がワールドの最後になるため。ほかの範囲はそのままで合う)
- `src/stages/kitSwap.test.ts` の例外に `127: ['p3:resistor:47000']`(戻しの抵抗は 47 kΩ でも飽和して同じ時間になる。筋の通った別解)
- 番号・件数・並びの期待値を直す。試作で落ちたのは次のファイル(**どれも番号・件数・一覧の書き換えで済む。判定・許容・盤を変えて通さない**):
  - `src/e2e/playthrough.test.ts`(130 面。星全部 **4550**・クリアのみ **3250**・練習なし **4305 / 3075**)、`src/stages/allStages.test.ts`・`stages.test.ts`(id 1〜47・50〜58・60〜133。「存在しない面」は 134)・`worlds.test.ts`
  - 表示の番号: `adapterStages`・`adapterRegulatorStages`・`ampStages2`・`bbdStage`・`cmosStages`・`gateStages`・`logicStages`・`transformerStages`(いずれも `src/stages/*.test.ts`)
  - 一覧: `fixtures.movable.test.ts`(電源・OUT が動かせない面の一覧)、`namedPoints.test.ts`(126 = X、130 = P、133 = D1・G1・Q1・D2・G2・Q̄2 を足す)
  - `src/game/progress.test.ts`・`src/game/labExamplesFilter.test.ts`・`src/ui/partCards.test.ts`・`src/ui/worldNav.test.ts`・`src/ui/screens/stageSelect.test.ts`
- 文書: 118 面と書いてある今の説明(`docs/arch/`・`docs/architecture.md`・README)を直す。過去のフェーズの記録(`3.64-dcdc.md`・完了したフェーズの表)は直さない

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] `npm run stages` で 130 面が出る。id 122 = 9、123 = 16、124 = 21、125 = 24、126 = 34、127 = 38、128 = 42、129 = 44、130 = 46、131 = 75、132 = 79、133 = 80
- [ ] プレビューの一覧で、ワールド 1・2・4・5・8 に新しい面が並び、題が読める。学ぶの第 4 章・第 10 章の紹介文の番号の範囲が合っている

## 対象外
- 新しい面のテストと盤の見た目の確認(T341・T342)、セーブデータの移行(公開前なので不要)

## 実装メモ

- id 122〜133 を `index.ts` に登録し、`worlds.ts` を spec の並びにした(使わなくなった `range` は消した)。章の範囲は chapter4 の終わりを `[[番:125]]`、chapter10 の終わりを `[[番:133]]` に。
- テストは番号・件数・一覧だけを直した。判定・許容・盤は変えていない。`progress.test.ts` は、面 6 の解放元が [38, 122]、面 10 が [33, 123] になったので、解放の例をそれに合わせた。
- `fixtures.movable.test.ts`: 電源が動かせない面に 125〜127・130〜133 を、OUT が動かせない面に 123・125〜133 を足した(実測。122・124 は OUT、122〜124・128・129 は電源が動かせる)。`kitSwap.test.ts` に 127 の例外を足した。
- 文書は `docs/arch/stages-api.md`(全 130 面・15 ワールド)と README の面数だけ直した(stages-api の 101 面・13 ワールドは前から古かった)。
- プレビューで、新しい 12 面の題が一覧に出ること、第 4 章「ステージ 18〜24」・第 10 章「ステージ 66〜80」がワールド 2・8 の範囲と合うことを確かめた。
