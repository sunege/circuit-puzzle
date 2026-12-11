# T225: 面 88〜91 の精度の星を 8% に・直前の出力を凡例で出し隠し

## 目的
ゲート 44(2026-12-04)の 2 つめの指摘。
1. 面 85〜88(id 88〜91)の精度の星「精度 1% 以内」は厳しい。8% 以内にする。
2. つまみなどを微調整するとき、グラフに残る直前の出力(「あなたの出力」/「出力」の線。前に「▶ 出力」で測った結果)が、いまの回路(「試し」の点線)と重なって邪魔になる。凡例のボタンで出し隠しできるようにする。

## 読むもの
- `src/judge/judge.ts`(`PRECISION_LIMIT`・`JudgeSpec`・星を決めるところ)
- `src/stages/validateParse.ts`(judge の読み取り)
- `src/stages/data/stage88.json`〜`stage91.json`
- `src/ui/screens/result.ts`(`clearStarLabel`・`judgeTolerance`・`starItems`)
- `src/ui/graph.ts`・`src/ui/graphLegend.ts`(`standardLegendItems`・`appendLegend`・`toggleItem`)、`src/ui/screens/measureController.ts`(グラフを描く所)
- `docs/arch/sim.md` か判定の節(`judge` の型を書いている `docs/arch/*.md`)、`docs/arch/ui-graph.md`

## 作るもの
- **精度の星を面ごとに**: `waveform` と `envelope` の判定に、省略できる `precision?: number`(精度の星の誤差の上限。省略時は今の 0.01)を足す。`validateParse.ts` で読む(正の数)。星の `precision` はこの値で決める。
  - 面 88〜91 の judge に `"precision": 0.08` を足す。ほかの面は変えない。
  - 結果シートの星の文言「精度 1% 以内」を、面の値から作る(0.08 → 「精度 8% 以内」)。`clearStarLabel` と同じ形の純粋な関数で、テストを足す。
  - 面 88〜91 の想定解は誤差 0 なので精度の星が取れる。テストに、誤差 0.08 以下で精度の星が付き、それより大きいと付かない例を 1 つ入れる(面 89 の調整 0.66(誤差 0.011)は付く・0.648(0.171)は付かない、など。値は本物の `evaluateBoard` で)。
- **直前の出力の出し隠し**: パズルの面のグラフ(波形のグラフ)の凡例「あなたの出力」(狭いときは「出力」)を、実験室のプローブの凡例と同じ形のボタン(`toggleItem`。`role=button`・`aria-pressed`・隠しているときは `.off`)にする。
  - 押すと、測った出力の線(と、その線にだけ付くもの)を隠す/出す。目標・許容幅・「いまの回路」(試し)はそのまま出す。
  - 隠した状態は、その面を開いている間は保つ(もう一度「▶ 出力」で測っても隠したまま)。面を開き直すと出す状態にもどる。保存はしない。
  - 実験室・学ぶの凡例の今の出し隠しは変えない。xy・スペクトル・ボードのグラフは対象外。
  - 測った出力がない(まだ測っていない)ときは今のまま(凡例に出ない)。
- 触るファイルは 400 行以下に(`graph.ts` は 384 行なので、足す分が多ければ分ける)。
- 文書: `docs/arch/` の judge の型・結果シートの文言・グラフの凡例の節。`docs/spec.md` の「AM ラジオの面(フェーズ 3.38)」に「面 88〜91 は精度の星 8%(ゲート 44)」。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] プレビューで面 89 を開き、測ってからつまみを動かし、凡例の「あなたの出力」を押すと出力の線が消えて「試し」の点線と目標が残る(スクショ)。想定解で精度の星が「精度 8% 以内」と出る

## 対象外
- 面 88〜91 以外の面の精度の値
- 実験室・学ぶの凡例

## 実装メモ
- 判定の `precision?`(waveform・envelope)を `precisionLimit(spec)` で読む。面 88〜91 に 0.08。星の文言は `precisionStarLabel`・`judgePrecision`(result.ts)。
- 出し隠し: `GraphInput.hideOutput/onToggleOutput`、凡例の項目は `standardLegendItems` の `toggleOut`(probe 0)で `toggleItem` になる。状態は measureController の `outputHidden`(保存しない・再測定でも保つ)。
- 実験室・単元の凡例・xy・スペクトル・ボードは変えていない。プレビューの確認(受け入れ基準 2 つめ)は管理者が行う。
