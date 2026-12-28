# アーキテクチャ 8 節 UI: 実験室のタイミングチャート(8.14c)

実験室の「グラフの種類」の「タイミング」(T387・T388)。何を見せるかは `docs/spec/3.76-lab-scope-timing.md` の 3・4 節。論理のパズルの面のタイミングチャート(`graphTiming.ts`・`timingModel.ts`。T305)とは別物で、共有するのは CSS の `.g-tm-label`・`.g-tm-lane` だけ。

- **種類の振り分け**: `GraphMode`・`GraphGeometry.kind` に `'timing'`。`graphRenderers.ts` の `RENDERERS.timing` は `stage.lab` なら `renderLabTimingGraph`、ほかは `renderTimingGraph`。`kind` が `'wave'` でないので水平カーソルは出ず「カーソル」は押せない(`LabGraphView.cursors` は残る)。なぞる操作は `playbackController` の `timeAtX` が `'wave'` と `'timing'` で受ける。
- **`labTimingModel.ts`(純粋)**: `LAB_LANE`(寸法)・`labLanes(probes, has, channels): LabLane[]`(上から OUT → 電流計 → CH。隠した段を除く。測定のあとに足した測定点も段にし、同じ名前は 1 段)・`laneRange(values, kind)`(内部値。0 を含む・20 mV / 20 µA の下限)・`laneAxisText(range, kind)`(最大に単位)・`laneReading(v, kind)`(下限の 1/1000 未満は 0 と読む)・`fitAxisLabels(labels)`(単位の付いた最後の数字に重なる手前の数字を省く)・`labTimingMinHeight(lanes, legendRows)`。0・1(T388): `bitRuns(times, values, win)`(状態 `'0'|'1'|'?'` が続く区間)・`bitCells(runs, win, minS)`(`spans` = 全部の段でそろう区間、`cells` = 段ごとの数字の時刻と文字)・`laneRange(values, kind, logic)`(logic なら電圧の段に 0〜5 V を含める)。
- **`graphLabTiming.ts`**: `renderLabTimingGraph(svg, GraphInput): GraphGeometry`。線の class・取り方(列ごとの最小・最大)・直前の出力・いまの回路は波形のグラフと同じ。音響モードの出力は塗りつぶしで、点の読みは出さない。細かく計算した線(`refined`)は使わない。
  - `paths` は測定点の番号の順(隠した段は空)、CH は `scopePaths`。`valueAt(p, t)` は測定点のあとに CH(p = 測定点の数 + 0・1)。点は列の中央なので、窓の両端の半列は端の値を返す。
  - 0・1(T388): 電圧の段だけ。読むのは強く見えている線(`ghost` なら「いまの回路」→ 直前の出力、ほかは出力 → いまの回路。CH はオシロの線)の計算の点そのまま(`scopeValues`)。`reserve`(演出中)は数字を出さず、範囲だけ 0〜5 V を含める。見た目は `.g-tm-cell`(`?` は黄)・`.g-tm-band`。
  - `readouts` は段の高さが 34 px 以上のときだけ。`{ x, y, p?, cls? }` の `p` が `valueAt` の番号、`cls` が色の class(`graphCursor.ts` の `placeReads`。省略すれば並びの順・`probe-p`)。
- **高さ**: `screens/graphDraw.ts` の `drawGraphIn(body, svg, mode, input)`(measureController はこれを呼ぶだけ)が、描く前に `labTimingHeight(input, W): { body, band }` で本体の `min-height` を決め、`.timing-body` を付ける。ほかの種類では両方外してスクロールも戻す。
  - `body` は凡例で隠した段も数える(隠すと本体は縮まず残りの段が高くなる)。`band` は出している段だけで、CSS の変数 `--band-chart-h` に入れる。
  - 狭い画面の帯: `compactPlay.ts` の `fitBand` が `--band-chart-h` を svg の高さにし、凡例を上へ隠す。`compact.css` の `.timing-body` が帯の中を縦にスクロールさせる(横のなぞりは `.graph-body` の `touch-action: pan-y` で分かれる)。
- **「表示」**: タイミングでは「電圧」の行を隠す(`labViewControls.ts`)。CH の行は波形だけ(`labChControls.ts`)。時間の行・ホイールは波形と同じ。
- **「論理値(0・1)」(T388)**: タイミングのときだけ出るボタン(`data-action="lab-bits"`、`aria-pressed`)。`LabGraphView.bits: boolean | null`(null = 自動。`labView.ts` の `showBits(view, board)` = 盤に論理ゲートかラッチがあれば出す)。`labViewKey` に入る。自動の判定の盤は `LabViewControlsOptions.board?()`。
- **回路例**: `labExampleGraphMode` は論理の判定の面を `'timing'` にする。
