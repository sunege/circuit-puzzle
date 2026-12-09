# T270: 音響モードのグラフを包絡線の塗りつぶしにする

T269 の音響モード(`stage.labAudio`)で、実験室のグラフの出力を **包絡線の塗りつぶし** で描く。描き方は、列ごとの最小〜最大の間を塗る形にする。音の波は 1 列に何周期も入り、今の縦線のぎざぎざは読みにくい。パズルの音の面の目標の帯(`envelopeBandPolygon`)と同じ見た目にそろえる(2026-12-09 の要望)。

## 読むもの

- `tickets/T269-lab-audio-mode.md`(音響モードの形)
- `docs/arch/ui-graph.md` の 8.5「グラフの描画」「試し表示・実験室の帯」「演出と再生」
- `src/ui/graph.ts`(出力の線を描く所・`valueAt`・`tracePaths` の呼び出し。いま 377 行なので、足す処理はほかのファイルに置く)
- `src/ui/graphLab.ts`(`traceSeries`・`EnvSeries`・`envelopePoints`)
- `src/ui/graphEnvelope.ts`(`envelopeBandPolygon`・`zigzagPath`)・`src/ui/graphPaths.ts`
- `src/ui/graphLegend.ts`(`probeLegendItem`・`standardLegendItems` の目標の帯の印)
- `src/ui/styles/graphEnvelope.css`・`graph.css` の `.g-out.probe-N`
- `src/ui/screens/labSettingsSheet.ts`(T269 のモードの説明の文)

## 作るもの

### 1. 出力の塗りつぶし

音響モードの実験室の波形のグラフ(「表示」が波形のとき)では、出力の線(`g-out`)の代わりに、測定点ごとに塗った多角形を描く。
- **形**: 上の端(`max`)を左から右へたどり、下の端(`min`)を右から左へたどる。
- **関数**: `graphEnvelope.ts` に `outputBandPolygon(series, p, xs, y): SVGElement | null` を足す。`EnvSeries` でなければ null を返し、今の線のまま描く。
- **class**: `g-out-band probe-p`。
- **色**: 測定点の色(`.g-out.probe-N` と同じ色)。塗りは不透明度 0.35 くらい、縁は同じ色の 1 px の線にする。CSS は `styles/graphEnvelope.css`。
- 「細かく計算」(T129 の `refined`)の窓でも同じ形で描く(`traceSeries` は今も `EnvSeries` を返す)。
- 次の線は、今のまま線で描く:
  - 直前の出力(`g-prev`)
  - 試しの線(`g-live`)
  - オシロの線
- 次の表示は変えない:
  - 周波数特性・XY・FFT の表示
  - 通常モード
  - パズルの面

### 2. 時刻の線と演出

音響モードでは、パズルの音の面(`envBands`)と同じにする。
- `valueAt` は null(点の読みを出さない)。
- `tracePaths` は `envelope: true` にする(縦の線の束を左から描く演出)。
- `GraphGeometry.n` も、音の面と同じ数え方に合わせる。

### 3. 凡例

音響モードでは、実験室の測定点の凡例の印(`probeLegendItem`)を、線ではなく塗った小さな四角にする(`g-out-band probe-p` の色。目標の帯の印 `rect` と同じ大きさ)。押して出し隠しできるのは今のまま。

### 4. 設定の説明の文

T269 のモードの説明に、「グラフは包絡線で塗ります」を足す。

### 5. 文書

`docs/arch/ui-graph.md` の 8.5 と、`docs/arch/ui-lab-learn.md` の 8.14「グラフの測定点・表示」に、音響モードの描き方を 1〜2 行書き足す。

## テスト

- `outputBandPolygon`:
  - `EnvSeries`(3 列)から、点が 6 つの多角形を作る。並びは「上の端を左から右へ」「下の端を右から左へ」。
  - `EnvSeries` でない点列には null を返す。
- 凡例: 音響モードのとき、測定点の項目の印が `rect` になる。今の凡例のテストに足す形でよい。

## 受け入れ基準

- `npm run check` が通る。`graph.ts` は 400 行以下。
- プレビューで、実験室 → 回路例 → 画面の面 98(id 101)「音の形を決める(ADSR)」を開いて「出力」を押し、次を確かめる。
  - OUT1 が、包絡線を塗った帯で描かれる(音の面の目標の帯と同じ見た目)。
  - 「表示」で時間を拡大しても、帯で描かれる。
  - 設定で通常モードに戻すと、今までどおりの線になる。
- PC 幅とスマホ幅で 1 枚ずつスクショを撮り、帯が枠からはみ出していないことを確かめる。

## 対象外

- 発音時間・余韻(T271)。
- パズルの音の面のグラフは変えない。

## 実装メモ

