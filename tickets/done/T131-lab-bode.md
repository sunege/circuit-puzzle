# T131: 実験室の周波数特性(ボード線図)

## 目的
フィルタや増幅回路の「周波数ごとの利得と位相」を描く。信号源の周波数を自動で変えながら計算し、出力の大きさと遅れを測る。RC フィルタの −3 dB の点、オペアンプの増幅率、共振回路の山が見える。

## 読むもの
- `docs/architecture.md` の 3.2(信号源の式)・8.14・10「第 7 回の改善」の「周波数特性」
- `tickets/done/T130-lab-spectrum.md` の実装メモ(グラフの種類の切り替え)
- `src/sim/transient.ts`・`src/sim/types.ts`(`SourceParams`)・`src/sim/probe.ts`、`src/stages/evaluate.ts`(盤面 → ネットリストの手順)、`src/board/model.ts`(`PlacedPart.params`)、`src/ui/graphSpectrum.ts`(描画の手本)、`src/ui/screens/labScope.ts`

## 作るもの
- **計算**(純粋。新しいファイル `src/sim/sweep.ts`):
  - `SWEEP_SETTLE = 15`・`SWEEP_MEASURE = 5`(周期)・`SWEEP_PPP = 200`(1 周期の点)。
  - `responseAt(netlist: Netlist, probes: Probe[], hz: number, amplitude: number): { db: number; phaseDeg: number }[]`: `simulate(netlist, { duration: 20 / hz, dt: 1 / (200·hz) })` の後ろ 5 周期(ステップ 3001〜4000)で、測定点ごとに s = Σ y·sin(2πft)、c = Σ y·cos(2πft)、振幅 a = 2·√(s² + c²) / 1000、位相 = atan2(c, s)(度、−180〜180)。db = 20·log10(a / amplitude)。netlist は呼ぶ側がその周波数で作る。
  - `sweepFrequencies(fMin, fMax, perDecade = 10): number[]`(fMin·10^(k/10)、両端を含む)。
- **盤から**(純粋。`src/stages/labSweep.ts`): `sweepNetlist(stage, board, sourceId, hz): { netlist; probes }`: 盤面の信号源 `sourceId` の `params` を `{ ...params, wave: 'sine', hz, extra: undefined }` にした盤で、`evaluateBoard` と同じ手順でネットリストを作る(**offset は残す**。トランジスタの増幅回路のバイアスのため)。基準の振幅は `params.amplitude`。
- **グラフの種類**: T130 の種類に「周波数特性」`'bode'` を足す(信号源が 1 つ以上あるときだけ選べる)。
- **測る**: 周波数特性を選ぶと、グラフの真ん中に「測る」ボタン。押すと 1 点ずつ `setTimeout(0)` で区切って計算し(画面を止めない)、「測っています 12/31」と出す。終わったら描く。結果は盤面・入力の信号源・範囲が同じ間は覚えておき、変わったら「測る」に戻る。
- **描画**(新しいファイル `src/ui/graphBode.ts`): 横は周波数(既定は対数。線形も選べる)、上 2/3 に利得 dB(目盛りは 10 dB か 20 dB ごと)、下 1/3 に位相(−180〜180°、90° ごと。「位相を出す」がオフなら利得だけで全体を使う)。見えている測定点ごとに今の色の折れ線と点。凡例は押すと隠す。タップ・なぞると、その周波数の縦線と読み「159 Hz −3.07 dB −44.5°」(見えている最初の測定点)。
- **設定**: 「表示」ポップアップに、周波数特性のときだけ「入力」(信号源が 2 つ以上なら選ぶ。並びは盤の部品の順、名前は「信号源 1」…。既定は 1 つ目)、「範囲」1 Hz〜1 kHz / 10 Hz〜10 kHz(既定)/ 100 Hz〜100 kHz、「周波数の軸 対数 / 線形」、「位相を出す」。入力の信号源が正弦波でなければ「正弦波にして測ります」と小さく出す。
- architecture.md の 3.5(`sweep.ts`)・8.14 を書き換え、10「第 7 回の改善」の「周波数特性」を「実装済み」にする。

## テスト(Opus の試作の実測。信号源の内部抵抗 0.1 Ω を含む)
- RC 低域(信号源 1 V → 1 kΩ → 節点 → 1 µF → GND): 10 Hz −0.03 dB・−3.6°、159 Hz −3.07 dB・−44.5°、1590 Hz −20.05 dB・−83.4°、10 kHz −35.97 dB・−87.9°(dB は ±0.05、位相は ±0.5°)。
- RC 高域(1 µF と 1 kΩ を入れ替え): 159 Hz −3.08 dB・44.6°、15.9 Hz −20.07 dB・83.4°。
- 反転増幅(0.1 V → 1 kΩ → −、− → 10 kΩ → 出力、+ は GND): 10 Hz〜10 kHz で 20.00 dB、位相の絶対値 180 ± 0.5°。
- 直列 RLC(1 V → 10 mH → 10 µF → 10 Ω → GND、10 Ω の上の節点): 503 Hz −0.90 dB・0.2°、159 Hz −19.17 dB・82.5°、1590 Hz −19.15 dB・−82.5°(後退オイラーの減衰で、理論の −0.09 dB より低い。それでよい)。
- `sweepFrequencies(10, 10000)`: 31 点、最初 10・最後 10000。
- `sweepNetlist`: offset 2.5 V・方形波の信号源が、offset 2.5 V・正弦波・指定の hz になり、extra が消える。

## 受け入れ基準
- [x] プレビューの実験室で信号源 → 1 kΩ → 1 µF の低域フィルタを組み、出力の測定点で「周波数特性」→「測る」を押すと、約 159 Hz で −3 dB になって下がっていく線と、0〜−90° の位相が描ける(スクリーンショット)
- [x] 測っている間も画面が固まらない(進み具合が出る)
- [x] 盤を編集すると「測る」に戻る
- [x] `npm run check` が成功する

## 対象外
- 小信号の交流解析(線形化した複素数の解析)
- 入力と出力の両方を測った比(入力は信号源の設定の振幅を基準にする)

## 実装メモ

- テストの数値は全部そのまま通った(RC 低域・高域・反転増幅・RLC・sweepFrequencies・sweepNetlist)。数値・仕様の変更なし。
- 状態の持ち主は `screens/labSweep.ts`(`createLabSweep`)、設定の行は `screens/labBodeControls.ts`。`GraphInput.bode`(`BodeInput`)で描画へ渡す。結果は盤面の参照・入力・範囲が同じ間だけ覚える。
- 見出し行のボタンは 375px で余裕がなく、種類のボタンの表記を短く(`GRAPH_MODE_SHORT`: FFT・Bode)・余白を 4px にして 1 段に収めた。T130 から `.lab-view-row[hidden]` が効いていなかった(スペクトル行が常に出ていた)のと、選択中のボタンの見た目がなかったのも直した。
- 375×812 で見出し行・XY の切り替え・周波数特性の測定を確認済み(T130 の未確認分)。
