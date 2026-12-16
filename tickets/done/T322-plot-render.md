# T322: 関数のグラフを描く

## 目的
T321 の `PlotFigure` を学ぶのカードの図として描く。

## 読むもの
- `docs/spec/3.67-learn-applied-2.md` の「3. 関数のグラフ」だけ
- `src/learn/plot.ts`(`plotData`。T321)、`src/learn/types.ts` の `PlotFigure`
- `src/ui/learnWave.ts`(`waveSvg`・凡例 `wave-legend`・印の描き方)、`src/ui/learnWavePlace.ts`(`WAVE_W`・`WAVE_H`・`placeMarkTexts`)、`src/ui/styles/learnWave.css`(線の色 `wv-line.c1〜c3`)
- `src/ui/screens/learnFigure.ts`(`figureEl` の振り分け)

## 作るもの
- 新しい `src/ui/learnPlot.ts`: `plotFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-plot` > `svg.plot-svg`(viewBox は波形の図と同じ 320×192)・凡例・`figcaption`)。`figureEl` に `case 'plot'`。
- 線: `plotData` の点を `path` に(`null` で `M` からやり直す)。枠の `clipPath` で切る。色・線の種類は曲線の番号で波形の図と同じクラスを使う(`wv-line` の色の並びを流用するか、同じ値の `pl-line.c0〜c3` を作る)。`dash` の曲線は破線。
- 軸: x の 0 と y の 0 が範囲の中なら、その位置に少し濃い線(座標軸)。目盛りは `plotData` の `xTicks`・`yTicks`。`x.label`・`y.label` は軸の端に小さく。
- 印: `marks` を波形の図の印と同じ見た目で(縦・横の破線、点、札の置き方は `placeMarkTexts` を使うか同じ考え方)。
- 凡例: `label` のある曲線だけ。破線は凡例の線も破線。
- 読み上げ: `svg` に `role="img"`・`aria-label`(仕様 3 節)。
- CSS は `styles/learnPlot.css` に分け、`styles/index.css` で読み込む。ダークでも読める色(変数)を使う。
- 純粋な座標の変換(値 → px)は `learnPlot.ts` の中の小さな関数でよい。DOM を使わない部分を分けて、枠で切られる点・x の 0 の線の位置をテストする。

## テスト
- 純粋な部分: x = 0〜2π の図で、x = π の px が枠の真ん中。y の範囲が −1〜1 のとき y = 0 の px が枠の縦の真ん中。
- `plotFigureEl` を jsdom で作れるなら(既存の UI のテストの書き方に合わせる): 曲線 2 本で `path` が 2 本、`dash` の曲線のクラス、凡例の数、`aria-label` の文。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、`javascript_tool` で `/src/ui/screens/learnFigure.ts` の `figureEl` を import し、次の 2 つを学ぶの画面に並べる: (1) `x: { from: 0, to: 6.2832, pi: true, label: 'θ' }`、`curves: [{ y: 'sin(x)', label: 'sin θ' }, { y: 'cos(x)', label: 'cos θ', dash: true }]`、`marks: [{ x: 1.5708, y: 1, text: '山' }]`。(2) `x: { from: 0, to: 0.004, label: 't' }`、`params: { f: 500 }`、`curves: [{ y: '(1+0.5*sin(2*pi*f*x))*sin(2*pi*10*f*x)' }]`。線が枠の中に収まり、π の札・凡例・印が重ならない。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」に `learnPlot.ts` の 1 行を足す

## 対象外
フェーザ図(T323)・周波数特性の図(T324)、曲線の動き。

## 実装メモ

## 実装メモ

- jsdom はないので、`plotFigureEl` のテストは偽の `document`(`vi.stubGlobal`)。純粋な所は `plotFrame`・`plotSegments`・`xTickLabels`。
- 横の目盛りの札は重なるとき何本おきかに間引く(−2π〜2π は π ごと。格子の線は π/2 ごとのまま)。
- `placeMarkTexts` に引数 `taken`(先に置いた文字の箱)を足した。印の札が `y.label`(左上)に重ならない。
- 線の種類は `pl-line.c0〜c3` + `dash`。凡例は `wave-legend`・`wave-sample` を流用。
