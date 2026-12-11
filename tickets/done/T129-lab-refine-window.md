# T129: 拡大した区間を細かく計算し直す

## 目的
観測時間が長く、信号源が速いと、T124 の刻みの上限(10 万ステップ)で計算が粗くなる(注意が出る)。拡大(T126)した区間だけを細かい刻みで計算し直して描けるようにする。例: 観測時間 20 s・5000 Hz で、2 s のまわりを 0.1 ms/div で見る。

## 読むもの
- `docs/architecture.md` の 3.2・3.4(`SimOptions`・`SimResult`)・8.14・10「第 7 回の改善」の「計算の刻み」「自動測定・細かく計算し直す」
- `tickets/done/T124-*.md`・`T126-*.md` の実装メモ
- `src/sim/transient.ts`(`simulate`)・`src/sim/types.ts`、`src/stages/evaluate.ts`、`src/stages/lab.ts`(`labDtFor`)、`src/ui/labView.ts`(`timeWindow`)・`src/ui/graphLab.ts`(`envelope`)、`src/ui/screens/labScope.ts`

## 作るもの
- **シミュレータ**(`transient.ts`): `SimOptions.recordFromS?: number`。指定があれば、`times`・`voltages`・`currents` には `t ≥ recordFromS − dt/2` のステップだけを入れる(配列の長さもその数。`times[0]` はその最初の時刻)。計算そのもの(0 から全ステップ)・`short`・`spark`・`warnings` は今と同じ。前のステップの値は記録の配列ではなく、今どおり別の変数(`capVoltage` など)で持っていることを確かめる。省略したときの結果は今とまったく同じ。
- **評価**(純粋。`src/stages/labRefine.ts`): `refineLabWindow(stage, board, t0, t1): { times: Float64Array; series: Float64Array[]; dt: number } | { error: string }`。
  - 刻み `dt = max(t1 / LAB_REFINE_MAX_STEPS, (t1 − t0) / 4000)`、`LAB_REFINE_MAX_STEPS = 400000`(0 から t1 まで計算するので、t1 が大きいほど刻みは粗くなる)。
  - `evaluateBoard` と同じ盤面・ネットリスト(`withStageFixtures`・`boardToNetlist(full, netlistContextOf(stage, full))`)で、`simulate(netlist, { duration: t1, dt, recordFromS: t0 })`。`series` は `probes` の並び(`readProbe`)。issues があれば error。
- **UI**(実験室だけ):
  - 拡大中で、今の計算の窓の中のステップ数が枠の幅(px)の半分より少ないとき、T126 の「表示」ポップアップに「この区間を細かく計算」ボタンを出す。グラフの左下の注意(T124)にも「表示 → この区間を細かく計算」と添える。
  - 押すと、ボタンを「計算中…」にして次のフレームで `refineLabWindow` を呼ぶ(同期でよい。上限 40 万ステップで 1 秒ほど)。結果があれば、その窓の線を細かい結果の `envelope` で描き、グラフの左下に「細かく計算した区間(刻み 5 µs)」と出す。
  - 細かい結果は、盤面・窓・観測時間のどれかが変わったら捨てる(元の結果で描く)。再生の時刻の線・電位の色・テスターは元の結果のまま。
- architecture.md の 3.4・8.14 を書き換え、10「第 7 回の改善」の「細かく計算し直す」を「実装済み」にする。

## テスト
- `simulate` の `recordFromS`: RC(1 kΩ・1 µF)に正弦 1 V・159 Hz を 0.1 s、dt 1e-5 で、`recordFromS: 0.05` の結果の `times[0]` ≈ 0.05、長さ 5001、各値が省略したときの結果の後半と一致する(`toBeCloseTo` 12 桁)。`short` も同じ。
- `refineLabWindow`: 観測時間 20 s・正弦 5000 Hz・5 V の信号源を 1 MΩ につないだ盤で、t0 = 2・t1 = 2.001 → dt = max(2.001 / 400000, 0.001 / 4000) = 5.0025e-6(1 周期 約 40 点)。区間の最大 > 4.9・最小 < −4.9。

## 受け入れ基準
- [ ] プレビューの実験室で観測時間 20 s・正弦 5000 Hz を測ると帯が乱れて注意が出る。シークバーを 2 s にして時間を 0.1 ms/div まで拡大し、「この区間を細かく計算」を押すと、正弦波が描ける(スクリーンショット)
- [ ] 盤を編集すると細かい線が消えて、元の結果で描かれる
- [ ] `npm run check` が成功する

## 対象外
- ワーカー(別スレッド)での計算
- 細かい結果を CSV・音に使う

## 実装メモ
- `simulate` は記録の添字 `r = n − n0` で書く(負の添字への書き込みは型付き配列で無視される)。`labRefine.ts`(stages)・`screens/labRefine.ts`(UI の持ち主。`formatStep`)・`GraphInput.refined`。
- 窓の最小は 10 µs/div(`TIME_DIVS`)なので、プレビューは 20 s・5 kHz を 2 s で 10 µs/div(窓 100 µs)まで拡大して確認(刻み 5 µs、正弦が描けた。0.1 ms/div でも同じ手順)。
- 細かい結果は盤面(測定した盤と今の盤の同一性)・窓が変わると使われない(捨てずに保持するが `current()` が null。上書きされる)。「盤を編集して消える」はプレビューでは窓の移動だけ確認、盤の編集はステータス 'stale' の既存の仕組みに乗せた(未確認)。
- 行数: play.ts 376・measureController.ts 349・graph.ts 361。

