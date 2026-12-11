# T130: 実験室のスペクトル(FFT)

## 目的
グラフを「周波数ごとの成分」で見られるようにする。方形波に奇数倍の高調波があること、波の頭が切れると高調波が増えること、フィルタで高い成分が減ることが目で見える。周波数の軸は線形と対数を選べる。

## 読むもの
- `docs/architecture.md` の 8.14・10「第 7 回の改善」の「スペクトル」
- `tickets/done/T98-lab-xy.md`・`T125-*.md`・`T126-*.md` の実装メモ
- `src/ui/screens/xyToggle.ts`(XY の切り替え)、`src/ui/graphXy.ts`(グラフを丸ごと描き替える手本)、`src/ui/labView.ts`・`src/ui/screens/labScope.ts`、`src/ui/screens/measureController.ts` の `draw`、`src/ui/graph.ts` の `GraphGeometry`、`src/ui/graphRange.ts` の `niceTicks`

## 作るもの
- **計算**(純粋。新しいファイル `src/ui/spectrum.ts`):
  - `fft(re: Float64Array, im: Float64Array): void`(長さ 2 のべき乗、その場で変換)。
  - `spectrum(times, values, t0, t1, n = 8192): { df: number; amp: Float64Array }`: t0〜t1 を n 点(t0 + (t1 − t0)·i / n)に線形補間で取り直し、平均を引き、ハン窓 w_i = 0.5 − 0.5·cos(2πi / n) を掛け、`amp[k] = 2·|X_k| / Σw`(k = 1〜n/2)、`amp[0] = |平均|`、`df = 1 / (t1 − t0)`。
  - `nyquist(dtSim, df, n)` = min(n/2 · df, 0.5 / dtSim)(これより上は描かない)。
  - `dbv(a) = 20·log10(max(a, 1e-6))`。
  - `spectrumPeak(sp, f)`: f に最も近い点の前後 2 点で最大の点 `{ f, a }`(タップの読みに使う)。
- **グラフの種類の切り替え**: XY のトグルを「グラフの種類」のボタン `.graph-mode-btn` に替える(見出し行。今の表記「波形」「XY」「スペクトル」)。押すとポップアップでその 3 つから選ぶ(XY は測定点が 2 つ以上のときだけ)。`LabGraphView` に `mode: 'wave' | 'xy' | 'spectrum'` を足し、今の XY の状態はこれに移す(T131 で `'bode'` を足す)。
- **描画**(新しいファイル `src/ui/graphSpectrum.ts`、`renderSpectrumGraph(svg, input): GraphGeometry`):
  - 区間 = 波形で見えている区間(T126 の `timeWindow`)。測定点 = 見えているもの(T125 の `hidden`)。測定点ごとに今の測定点の色で、点 k = 1〜(nyquist / df) を折れ線で描く。
  - 横軸: 線形(0〜上端)か対数(df〜上端、10 倍ごとの目盛り「10」「100」「1k」「10k」Hz)。上端は、信号源があれば min(nyquist, 信号源の最大の周波数 × 20 を 1-2-5 で切り上げ)、なければ nyquist。
  - 縦軸: 振幅 V(0〜最大の 1.1 倍)か dBV(最大を 10 dB 単位で切り上げた値から 80 dB 下まで)。
  - 凡例は波形と同じ(押すと隠す)。
  - グラフをタップ・なぞると、その周波数に縦線と読み「50.0 Hz 5.00 V(14.0 dBV)」(`spectrumPeak`。見えている最初の測定点)。再生の時刻の線・グラフをなぞって時刻を動かす操作・水平カーソルはスペクトルでは出さない(`GraphGeometry` に `kind: 'wave' | 'xy' | 'spectrum'` を足して、時刻の線・なぞる操作が見る。今の `xy?: boolean` はこれに置き換えてよい)。
- **設定**: T126 の「表示」ポップアップに、スペクトルのときだけ「周波数の軸 線形 / 対数」「縦軸 V / dB」を出す(既定は対数・dB)。時間の行はそのまま使える(区間を変えるとスペクトルが変わる)。
- architecture.md の 8.14 を書き換え、10「第 7 回の改善」の「スペクトル」を「実装済み」にする。

## テスト(Opus の試作の実測。信号源 + 1 MΩ の節点、観測 = 区間、dt = 観測 / 10000、n = 8192)
- 正弦 5 V・50 Hz、1 s: df = 1、amp[50] ≈ 5.000(0.5% 以内)、amp[0] < 0.01。
- 方形波 5 V・10 Hz、1 s: amp[10] ≈ 6.366、amp[30] ≈ 2.122、amp[50] ≈ 1.273(1% 以内)、amp[20] < 0.01。
- 三角波 3 V・100 Hz、0.1 s: df = 10、amp[10] ≈ 2.432、amp[30] ≈ 0.270(1% 以内)。
- 混ざった波(正弦 2 V・500 Hz + extra 0.5 V・1500 Hz)、0.2 s: df = 5、amp[100] ≈ 1.999、amp[300] ≈ 0.499。
- `fft`: 長さ 8 の既知の列(例: [1,0,0,0,0,0,0,0] → すべて 1)。
- `dbv(1) = 0`、`dbv(0)` が −120。

## 受け入れ基準
- [ ] プレビューの実験室で方形波 5 V・10 Hz を測り、グラフの種類を「スペクトル」にすると、10・30・50 Hz… に山が並び、20・40 Hz には山がない(スクリーンショット、対数軸)
- [ ] 線形・対数、V・dB を切り替えられる
- [ ] 信号源 → 抵抗 → コンデンサの低域フィルタの入力と出力を並べると、出力の高い周波数の山が低い
- [ ] 「波形」に戻すと、今までどおり再生・なぞる操作ができる
- [ ] `npm run check` が成功する

## 対象外
- 窓関数の選択(ハン窓だけ)
- 周波数特性(T131)

## 実装メモ
- `ui/spectrum.ts`(fft・spectrum・nyquist・dbv・spectrumPeak)と `ui/graphSpectrum.ts`(`renderSpectrumGraph`)。試作の数値はすべて一致。種類は `LabGraphView.mode`、ボタンは `screens/graphModeButton.ts`(既存の `labMode.ts` は別物で名前がぶつかるため)。`xyToggle.ts` は削除、`GraphGeometry.xy` は `kind` に置き換え。
- 見出し行がボタン 1 つぶん増えて 800px 幅でも入らなくなったため、`.graph-head` を `flex-wrap`、`.graph-lab-buttons` を `flex: 1 0 auto` にして、入らなければボタンの組が 2 段目へ回る。375px は未確認。
- T131 は `GraphMode` に 'bode' を足し、`measureController.ts` の `RENDERERS`・`graphModeButton.ts` の `MODES`・`GRAPH_MODE_LABELS` に足す。スペクトルは `measured.sim` から計算(細かく計算し直した窓は使わない。種類が波形以外の間は「細かく計算」も出ない)。
- スペクトルの dB 軸の最上段の目盛りの文字が「試し」の札と重なって一部隠れる。低域フィルタ(RC)の並べ表示は UI では未確認。
