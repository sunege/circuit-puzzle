# T294: XY 表示で電流計を使う

## 目的
実験室の XY 表示で、縦の軸に電流計を選べるようにする。電圧の測定点が 1 つと電流計があれば、横 = 電圧・縦 = 電流で I-V を自分で描ける(回路例「中の仕組み」で使う)。仕様は `docs/spec/3.60-curve-tracer.md` の「XY 表示で電流計」。

## 読むもの
- `docs/spec/3.60-curve-tracer.md` の「XY 表示で電流計」
- `docs/arch/ui-lab-sound.md` の「XY 表示」、`docs/arch/stages.md` の「電流計」の段落(測定点の並びは 電圧 → 電流)
- `src/ui/graphXy.ts`・`src/ui/labView.ts`(`effectiveMode`)・`src/ui/screens/graphModeButton.ts`

## 作るもの
- XY を選べる条件: 電圧の測定点が 2 つ以上、または 電圧の測定点が 1 つ以上かつ電流計が 1 つ以上。それ以外は今までどおり波形に戻す。
- 軸の選び方(純粋な関数 `xyAxes(probes)` などに分ける): 電圧が 2 つ以上なら 横 = 1 つ目の電圧・縦 = 2 つ目の電圧(今までどおり)。電圧が 1 つなら 横 = その電圧(V)・縦 = 1 つ目の電流計(mA。値は ×1000)。
- 軸の名前は軸ごとの単位で「OUT1 [V]」「電流1 [mA]」。今の `k`(面の 1 つ目の測定点が電流なら全体を mA にする)は、軸ごとの倍率に置き換える。
- `docs/arch/ui-lab-sound.md` の「XY 表示」と `docs/arch/stages.md` の「見出し行・XY・…は電圧の測定点だけ」を書き換える。

## テスト
- `xyAxes`: 電圧 2 つ → 電圧・電圧。電圧 1 つ + 電流 1 つ → 電圧・電流。電圧 0 + 電流 2 → null。電圧 1 つだけ → null。
- 実験室の盤(信号源 三角波 9 V・0.5 Hz → 1 kΩ → 電流計 → ダイオード → GND、OUT1 をダイオードの上、観測時間 2 s)を評価して XY を描くと、縦の目盛りが mA で、いちばん右の点がおよそ (0.782 V, 8.22 mA)(±1 %)。
- `effectiveMode`: 上の盤(電圧 1・電流 1)で `'xy'` が保たれる。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] 2 つの電圧で描く今までの XY が変わらない(既存のテスト)
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 横の軸に電流を選ぶこと、測定点を自由に選ぶ UI

## 実装メモ
- `xyAxes(probes)` は `xyPath.ts`。`xyAvailable(電圧の数, 電流計の数)` を `labView.ts` に置き、`effectiveMode` の 5 つ目の引数 `currentCount`(省略は 0)と `graphModeButton.setCurrents` で使う。`measureController` は電圧 1 つ以上のとき電流計の数も渡す。
- 軸の `k` は軸ごと(`XyAxis.k`)。評価の測定点の番号(`probe`)で名前を引くので、電流の名前(電流1)がそのまま軸の名前になる。
- テストは `graphXy.test.ts`(盤の評価と描画: 最右点 (0.782 V, 8.22 mA) ±1 %)と `xyPath.test.ts`。画面(ボタンの出し隠し)は未確認。
