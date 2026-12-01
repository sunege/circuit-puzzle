# T133: 実験室の計測器の手直し

## 目的
フェーズ 3.14 の実装で残った小さな点を 4 つ直す。どれも実験室だけの見た目と操作で、面の判定・セーブの形式・シミュレータは変えない。

1. スペクトル・周波数特性で、縦軸のいちばん上の目盛りの文字が左上の「試し」の札に重なる。
2. 凡例の項目(T125)をキーボードで押して描き直すと、焦点が外れる。
3. 周波数特性(T131)を出している間も、「測定」ボタン(T128)が波形の統計を出す。
4. 実験室の信号源のシートで「混ざった波」(`SourceParams.extra`)を選べない(T126 の受け入れ確認は保存データを書き換えて行った)。

## 読むもの
- `docs/architecture.md` の 10「第 7 回の改善」の「計算の刻み」「スペクトル・グラフの種類」「周波数特性」
- `src/ui/screens/liveToggle.ts`、`src/ui/screens/measureController.ts`(`liveShown`・`opts.liveButton`・`opts.mode`)、`src/ui/labView.ts`(`effectiveMode`)
- `src/ui/graphLegend.ts`(`toggleItem`)、`src/ui/graph.ts` の凡例を足すところ
- `src/ui/screens/labMeasureButton.ts`、`src/ui/screens/labHeadButtons.ts`
- `src/ui/screens/labMode.ts`(`openLabSource`・`choiceRow`)、`src/stages/lab.ts`(`LAB_AMPLITUDES`・`LAB_HZS`・`labSourceHzMax`)、`src/sim/types.ts`(`SourceParams.extra`)、`src/ui/format.ts`(信号源の表記)

## 作るもの

### 1. スペクトル・周波数特性では「試し」の札を隠す
- スペクトル(`graphSpectrum.ts`)と周波数特性(`graphBode.ts`)は試しの線を描かないので、その 2 つの間は「試し」のボタン(`liveToggle` の `el`)を `hidden` にする。波形・XY では今までどおり出す。
- 切り替えの判定は、実際に描くグラフの種類(`effectiveMode` の結果。measureController が描き分けに使っているもの)で行う。グラフの種類を変えたらすぐ反映する。
- 札を隠している間は凡例の左端のずれ(`getLiveInset`)も 0 になる(`offsetWidth` が 0 になるので今の作りのままでよいはず。違えば直す)。
- 目盛りの文字の位置は変えない。

### 2. 凡例を押したあとも焦点を保つ
- 凡例の項目 `g.g-legend-item` に `data-probe="N"` を付ける。
- グラフを描き直すとき、描き直す前に焦点が `svg` の中の `.g-legend-item` にあったら、描き直したあと同じ `data-probe` の項目に `focus()` を戻す(波形・XY・スペクトル・周波数特性のどれでも)。焦点がほかにあれば何もしない。
- 置き場所は描き直しをまとめているところ(measureController の描画の入口など)でよい。

### 3. 周波数特性の間は「測定」を使えなくする
- グラフの種類(`effectiveMode` の結果)が `'bode'` の間、「測定」ボタン(`.graph-measure-btn`)を `disabled` にし、`title` を「波形・XY・FFT のときに使えます」にする。開いていたポップアップは閉じる。
- 波形・XY・スペクトルに戻したら使えるようにする(`title` は外す)。スペクトル・XY の間は今までどおり波形の見えている区間で計算する(T128 の決めごと)。
- `labHeadButtons.ts` の `sync`・`syncView` のどちらでも状態がそろうようにする。

### 4. 信号源のシートで「足す波」を選ぶ
- `openLabSource` のシートの「速さ」の行の下に 2 行を足す。
  - 「足す波」: 「なし」と `LAB_AMPLITUDES` の各値(`0.1 V`…`9 V`)。今の `extra?.amplitude` に `aria-pressed`(なければ「なし」)。
  - 「足す波の速さ」: `LAB_HZS` の各値(表記は `formatHertz`)。今の `extra?.hz` に `aria-pressed`。足す波が「なし」の間はこの行を `hidden` にする。
- 「なし」を選ぶと `extra` を消す(`extra: undefined` ではなくプロパティを持たない形にする。保存・比較 `sameParams` で差が出ないように)。
- 足す波の大きさを初めて選んだとき(`extra` がないとき)の速さは、純粋な関数 `defaultExtraHz(hz)` で決める(`src/stages/lab.ts` に置く): `LAB_HZS` のうち `hz × 10` 以上で最小のもの。なければ `LAB_HZS` の最後(5000)。すでに `extra` があるときは今の速さを保つ。
- 足す波は波の形(正弦・方形・三角)に関係なく、正弦波で足される(シミュレータの今の式どおり)。
- 盤の信号源の表記(`format.ts`)は今の 2 行の書き方のままでよい。
- 盤の部品の札が 2 行になって重なるなら、プレビューで確かめて報告する(`src/ui/board/labels.ts` は 399 行なので、直すなら先に分ける)。
- 刻み(`labDtFor`)はすでに `extra.hz` を見ているので変えない。

### 記録
- architecture.md の 10「第 7 回の改善」の末尾に「T133 実装済み(手直し)」の項目を 1 つ足し、上の 4 点を短く書く。`defaultExtraHz` は 6 章(実験室)の関数の並びにも書き足す。

## テスト
- `defaultExtraHz`: 0.5 → 5、1 → 10、2 → 20、50 → 500、500 → 5000、1000 → 5000、5000 → 5000。
- 信号源のシートの「なし」で `extra` を持たない形になることを、シートの関数を分けるなどして純粋な関数で確かめられるならテストする(例: `withExtraAmplitude(params, amplitude | null): SourceParams`。名前は自由)。
  - `withExtraAmplitude({ wave: 'sine', amplitude: 5, hz: 1 }, 1)` → `extra: { amplitude: 1, hz: 10 }`
  - それに `withExtraAmplitude(…, 2)` → `extra: { amplitude: 2, hz: 10 }`(速さを保つ)
  - それに `withExtraAmplitude(…, null)` → `'extra' in result` が false
- 1〜3 は DOM の操作なので、プレビューで確かめる。

## 受け入れ基準
- [ ] プレビューの実験室で、グラフの種類を FFT・Bode にすると「試し」の札が消えて縦軸のいちばん上の目盛りが読める。波形に戻すと札が出る
- [ ] 凡例の OUT1 に Tab で焦点を当てて Enter を押すと、線が隠れて焦点は OUT1 の項目に残る。もう一度 Enter で戻る
- [ ] Bode の間は「測定」が押せない。波形に戻すと押せる
- [ ] 信号源のシートで「足す波」を 1 V・500 Hz にして、正弦 5 V・1 Hz、観測 5 s で出力すると、グラフが 1 Hz の波に細かい帯が乗った形になる。「表示」で 2 s のあたりを 1 ms/div まで拡大すると 500 Hz の正弦が見える。「なし」に戻すと帯が消える
- [ ] `npm run check` が成功する

## 対象外
- 足す波の形(正弦以外)・足す波を 2 つ以上
- ふつうの面・自作の問題の信号源のシートの変更
- 周波数特性での自動測定(利得・位相の表)

## 実装メモ
- 札は measureController の refresh で `effectiveMode` が spectrum/bode のとき `hidden`、描き直し(`draw`)は焦点の `data-probe` を戻す。測定ボタンは `labMeasureButton.render` で bode のとき disabled。
- 足す波は `lab.ts` の `defaultExtraHz`・`withExtraAmplitude`・`withExtraHz`(テストは `labExtra.test.ts`)。シートに 2 行。
- プレビューでの画面確認はしていない(テストと型のみ)。盤の札が 2 行で重ならないかも未確認。
