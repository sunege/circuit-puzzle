# T68: 近づいたかが分かる表示

## 目的
外れた測定には誤差の数値と手がかりが出るが、**前の測定より近づいたのか遠ざかったのか**は、数値を覚えて比べるしかない。前回との比べを矢印で見せ、試行錯誤の手応えを出す。

## 読むもの
- `docs/architecture.md` の 4(`JudgeResult.error` `ripple`)・8.5(`measure.ts` の `headParts`・`measureHints`・`measureController`)・8.8(ripple・oscillation の項目)
- `src/ui/measure.ts`、`src/ui/screens/measureController.ts`、`src/ui/screens/graphStatus.ts`、`src/ui/screens/play.ts`

## 作るもの
- **近さの数** `closeness(stage, result): number`(`measure.ts`、純粋。小さいほど目標に近い。1 以下で合格の範囲)。
  - waveform・oscillation: `result.error / tolerance`。
  - ripple: max(`error / tolerance`, `ripple / rippleMaxV`)。
  - ショートは Infinity。
- `measureController` は、この面に入ってからの「1 つ前の測定」の近さを覚える。面を出たら忘れる。セーブには入れない。
- 新しい測定が不合格で、1 つ前の測定があるとき、見出し行の誤差(ripple・oscillation は最初の項目)の後ろに印を付ける。
  - 近づいた(近さが 0.9 倍未満): 「↓ 近い」(`.trend.better`、`--ok` 色)
  - 遠ざかった(1.1 倍を超える): 「↑ 遠い」(`.trend.worse`、`--danger` 色)
  - ほぼ同じ: 「→」(`.trend.same`、薄い色)
  - `short` の表記では矢印だけ。`title` に「前回 誤差 12.0% → 今回 6.0%」。
- 合格したときは印を出さない(今の「一致!」を優先)。
- 状態の行の手がかりの全文(タップで開く `.graph-status-full`)の最後に「前回より近づきました(誤差 12.0% → 6.0%)」の 1 行を足す。
- テスト(`measure.test.ts`): `closeness` の 3 種類の判定と、矢印の決め方(0.9・1.1 の境目)。
- architecture.md の 8.5 に書き足す。

## 受け入れ基準
- [ ] 面 2 で 10 kΩ と 1 kΩ で測って外し、次に 20 kΩ と 10 kΩ に近い組み合わせで外れると「↓ 近い」が出る
- [ ] その逆の順で測ると「↑ 遠い」が出る
- [ ] 面に入り直すと、最初の測定には印が出ない
- [ ] 375×812 で見出し行が 1 行に収まる
- [ ] `npm run check` が成功する

## 対象外
- 測定の履歴の一覧

## 実装メモ
- `closeness`・`trendKind`・`measureTrend` は `measure.ts`。印は `HeadPart.trend`、全文の 1 行は `MeasureHints.note`(手がかりが出ない不合格では note も出ない)。CSS は `graph-status.css` の末尾。
- 「1 つ前」は直前の測定(stale になった盤面でも、同じ盤面の測り直しでも)。前回がショートなら今回は better(誤差の表記は「ショート」)。印は fresh のときだけ(stale の「前回:」には付けない)。
- 375×812 の面 2 で、50% → 20% で「↓ 近い」、20% → 50% で「↑ 遠い」が 1 行に収まることを確認。ripple・oscillation は単体テストのみ。

