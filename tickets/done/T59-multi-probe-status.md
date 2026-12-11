# T59: 測定点が 2 つの面の表示

## 目的
面 30 のグラフの見出し行(測定結果)と結果シートに、OUT1 の周波数と振れ幅しか出ない。OUT2 の三角波が合っているかは、グラフの線を見て比べるしかない。面 4(OUT1・OUT2 の waveform)でも、誤差は最も大きい 1 つしか出ない。**測定点(プローブ)が 2 つの面では、測定点ごとの結果を出す**。

## 読むもの
- `docs/architecture.md` の 4・8.5(`measure.ts` の `headParts`、`measureController` の 1 行に収める仕組み)・8.6(`result.ts`)・8.8(`oscillationParts.ts`)
- `src/ui/measure.ts`、`src/ui/oscillationParts.ts`、`src/ui/screens/measureController.ts`、`src/ui/screens/result.ts`、`src/ui/graph.ts`(`rippleSummary`)、`src/judge/judge.ts`(`perProbe` `oscillation`)

## 作るもの
- `oscillationSummary` を、プローブごとの一覧を返せるようにする。例えば `oscillationSummaries(stage, target, result): OscillationSummary[]`。今の「最も悪い 1 つ」を使う所は、一覧から選ぶ形にする。
- 見出し行(`headParts`)。プローブが 2 つの面だけ、測定点ごとの項目にする。1 つの面は今のまま。
  - oscillation: 「OUT1 2.27 Hz・18.0 V✓」「OUT2 2.27 Hz・9.00 V✓」。`short` は「OUT1✓」「OUT2✓」。
  - waveform: 「OUT1 誤差 1.2%✓」「OUT2 誤差 3.4%✓」。`short` は「OUT1 1.2%✓」。
  - 入りきらないときの縮め方は今と同じ(`short` → 小さい文字 → 省略記号。各項目の `title` に全文)。
  - 不合格の項目は ✗。どちらの測定点が外れているかが見て分かること。
- 結果シート(`resultMetrics`)。プローブが 2 つなら測定点ごとに 1 行(「OUT1 周波数 2.27 Hz(目標 2.27)・振れ幅 18.0 V(目標 18.0)」など)。375×812 で結果シートの高さが画面の 36% 以下のまま。入らなければ文字を 1 段小さくする。
- 手がかり(`diagnose`)は今のまま(すでに「OUT1: 」を付けている)。
- テスト(`measure.test.ts` `result.test.ts`)。面 30 と面 4 の想定解で、測定点ごとの項目と行が出る。
- architecture.md の 8.5・8.6・8.8 を書き換える。

## 受け入れ基準
- [ ] 面 30 の想定解で「出力」すると、見出し行に OUT1 と OUT2 の両方の結果が見える(375×812 では short の表記でよい)
- [ ] 面 30 の結果シートに、OUT1・OUT2 それぞれの周波数と振れ幅が出る
- [ ] 面 4 で OUT2 だけ外すと、見出し行で OUT2 が ✗ になる
- [ ] 測定点が 1 つの面の表示が変わらない
- [ ] `npm run check` が成功する

## 対象外
- グラフの線や凡例の変更

## 実装メモ
- `oscillationSummaries` でプローブごとの一覧を返し、`oscillationSummary` は一覧から誤差最大を選ぶ形に。見出し行・結果シートはプローブが 2 つ以上のときだけ測定点ごと(waveform も同様)。
- 結果シートの測定点ごとの行は `.result-error.multi`(11px)。375×812 で面 30 は約 36.8%(全面クリアの締めの一言なしの値。1 つの面の面 29 も元から 36.4%)。面 4 は約 34%。
- 面 4 の「OUT2 だけ外れる」実盤面は直列分圧のため作れず(両方動く)、テストは判定の perProbe を差し替えて確認。
