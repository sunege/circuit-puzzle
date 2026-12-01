# T143: 単元の図と「動かす」カード

## 目的
単元のカードに回路の図を出し、「動かす」カード(部品の値を切り替えると、電流計・OUT の数値が変わる)を作ります。図は盤と同じ見た目の、操作できない小さな SVG です。

## 読むもの
- `docs/architecture.md` の 10「第 9 回: 学ぶ」、8.15(T142)
- `src/learn/tweak.ts`・`stages.ts`(T141)、`src/ui/screens/learn.ts`(T142。カードの描き方)
- `src/ui/screens/reference.ts`(`createReferenceSvg`。図はこれと同じ描き方)、`src/ui/board/render.ts`(`renderBoard`)、`src/ui/board/geometry.ts`(`contentBounds`)
- `src/stages/types.ts`(`withStageFixtures`・`stageMarkers`)
- 焼けた・熱い部品の色(`styles/` を `burn`・`hot` で grep)

## 作るもの

### 図(`ui/staticBoard.ts`)
- `staticBoardSvg(stage, board, label): SVGSVGElement`: `renderBoard` で描き、`contentBounds` で表示範囲を回路に合わせた、操作できない SVG(`class="board-svg static-board"`・`role="img"`・`aria-label`)。`reference.ts` の `createReferenceSvg` もこれを使うように書き換える(見た目は変えない)。
- 単元の `figure`: `show: 'fixed'` は固定部品と固定の配線だけの盤(`withStageFixtures(stage, EMPTY_BOARD)`。固定の配線も描かれること)、`'reference'` は `withStageFixtures(stage, stage.reference)`。`aria-label` は「回路の図」。
- `text`・`choice`・`number` のカードは、`figure` があれば本文の先頭(`text`)か問いの上(`choice`・`number`)に `.learn-figure` で出す。図の高さは狭い画面で 220 px まで、広い画面で 300 px まで(横は幅いっぱい、縦横比は保つ)。

### 「動かす」カード
- 上から `prompt`、図(`tweakBoard(stage, card, 選んだ番号)` の盤)、選択肢のボタンの列(`.learn-tweak-options`。横に並べ、入らなければ折り返す。押されているものに `aria-pressed="true"`)、数値の箱(`.learn-readings`)。
- 数値の箱: `tweakReadings` の各行を「電流 9.00 mA」のように大きめの文字(20 px・等幅の数字)で並べる。`heat` が `'hot'` なら「熱い」、`'burned'` なら「焼けた」の札を箱の右上に出す(色は盤の熱い・焼けた印と同じ系統)。
- はじめは選択肢 0 を選んだ状態。2 つ以上の選択肢を試したら(はじめの 0 も数える)カードは済み。済む前は箱の下に「ほかの値も試してみよう」と出す。
- 選択肢ごとの結果はカードの中でメモ化する(同じ選択肢を押し直しても計算し直さない)。計算は同期でよい(単元の面は 1 秒・1000 ステップの直流)。
- 図の部品の値の文字(「1 kΩ」など)が、選んだ値に変わること。`remove` の選択肢では部品が消えた図になること。

### 記録
- architecture.md 8.15 に図と「動かす」カードの関数・クラス名を書き足す。10「第 9 回: 学ぶ」の T143 を「実装済み」にする。

## テスト
- `staticBoardSvg` を使った `createReferenceSvg` の既存のテストが通る。
- 「動かす」カードの状態(試した選択肢の集合 → 済んだか)を純粋な関数にしてテストする。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅)
- [ ] 1-1 の 4 枚目に電池 2 個の図、1-2 の 2 枚目に切れた回路(抵抗の下と電流計の間に線がない)の図が出る
- [ ] 1-3 の「動かす」で、1 kΩ → 9.00 mA、2 kΩ → 4.50 mA と変わり、図の値の文字も変わる。2 つ試すまで「次へ」が押せない
- [ ] 1-4 の「動かす」で、電流と「真ん中」の 2 行が出る(8.2 kΩ で 0.978 mA・8.02 V)
- [ ] 1-7 の「動かす」で、100 Ω に「熱い」、47 Ω に「焼けた」の札が出る
- [ ] 1-8 の「動かす」で「切れている」を選ぶと、まん中の抵抗が図から消え、0 mA・9.00 V・0 V になる
- [ ] 面の結果の「想定解を見る」の図が今までどおり出る
- [ ] ダークでも図と数値が読める
- [ ] `npm run check` が成功する

## 対象外
- 図の上の電位の色・電流の流れ(盤の層は使わない)
- 「組む」カード(T144)

## 実装メモ
- `staticBoardSvg` を `ui/staticBoard.ts` に切り出し、`createReferenceSvg` は `reference-svg` クラスを足すだけにした(見た目は同じ)。
- 「動かす」の純粋な関数は `learnTweakModel.ts`(テストは `learnModel.test.ts` に同居)。
- 図の熱い・焼けた印は盤に描かず、数値の箱の札だけ(札の色は `--hot`・焼けた用の茶色)。
- 受け入れ基準はスマホ幅・PC 幅(ダーク)でプレビュー確認済み。想定解のシートは図を単体で描いて確認(実際のクリア画面までは遊んでいない)。
