# T270: 音響モードのグラフ(包絡線の塗りつぶし・再生位置の線)

T269 の音響モード(`stage.labAudio`)で、実験室のグラフの出力を **包絡線の塗りつぶし** で描く。描き方は、列ごとの最小〜最大の間を塗る形にする。音の波は 1 列に何周期も入り、今の縦線のぎざぎざは読みにくい。パズルの音の面の目標の帯(`envelopeBandPolygon`)と同じ見た目にそろえる(2026-12-09 の要望)。

もう 1 つ、T269 の「▶ 発音」で鳴っている間は、**グラフの時刻の線を鳴っている位置に合わせて動かす**(同じ日の追加の要望)。どこを聞いているかが目で追える。

## 読むもの

- `tickets/done/T269-lab-audio-mode.md`(音響モードの形・「▶ 発音」・`labSoundPlayer` の `position()`)
- `src/ui/screens/playbackController.ts`(`seekTo`・`view`・`clampToWindow`)・`src/ui/graphCursor.ts`(時刻の線 `.g-cursor`)
- `src/ui/screens/measureController.ts` の返す形(`playback`・`playbackKey`。いま 375 行)・`measureTypes.ts`
- T269 で作った発音の配線のファイル(たとえば `labVoice.ts`)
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

### 2. 点の読み

音響モードでは、パズルの音の面(`envBands`)と同じにする。
- `valueAt` は null(時刻の線の上に点と値の札を出さない。帯の上では読みが決まらないため)。
- `GraphGeometry.n` も、音の面と同じ数え方に合わせる。
- 音響モードは左から描く演出をしない(T269)ので、`tracePaths` の `envelope` は変えなくてよい。

### 3. 再生位置の線

「▶ 発音」で鳴っている間、グラフの時刻の線(T83 の `.g-cursor` と上の時刻の札)を、鳴っている位置に合わせて左から右へ動かす。
- **線**: 今の再生の時刻の線をそのまま使う。新しい線は作らない。盤の電位の色・電流の流れ・スイッチの記号・再生の行のシークバーも、同じ時刻に合わせて動く(再生の行で時刻を動かすのと同じ)。
- **時刻**: T269 の player の `position()`。
  - 観測時間が 0.1 s 未満で、くり返して鳴らすときは、`position()` を観測時間で割った余りにする。線は鳴っている間、左から何度も走る。
- **作り**:
  - requestAnimationFrame で、鳴っている間は毎フレーム時刻を置く。
  - measureController の返す形に `seekPlayback(t)` を足す(`playback.seekTo` を呼ぶ)。
  - 置いたあとの段階は paused でよい。
- **終わったとき**: 音が終わったら(■ で止めたときも)、線を観測時間の終わり(右端)に置く。
- **ほかの操作が先**: 鳴っている間に、再生の行(▶・シークバー・✕)、グラフのなぞり、キーで時刻を動かしたら、音を止める。
  - 見分け方: 前のフレームで置いた時刻と、今の `playback()` の時刻・段階が違えば、ほかの操作で動いたとみなす。
- **拡大中**: 「表示」で時間を拡大していて、時刻が窓の外にあるときは、線を窓の端に止めるか、出さない。どちらでもよい(今の再生の行と同じにする)。
- **reduced-motion**: 線は動かさず、音だけ鳴らす。終わりの位置(右端)に置いたままにする。

### 4. 凡例

音響モードでは、実験室の測定点の凡例の印(`probeLegendItem`)を、線ではなく塗った小さな四角にする(`g-out-band probe-p` の色。目標の帯の印 `rect` と同じ大きさ)。押して出し隠しできるのは今のまま。

### 5. 設定の説明の文

T269 のモードの説明に、「グラフは包絡線で塗ります」を足す。

### 6. 文書

- `docs/arch/ui-graph.md` の 8.5 と、`docs/arch/ui-lab-learn.md` の 8.14「グラフの測定点・表示」に、音響モードの描き方を 1〜2 行書き足す。
- `docs/arch/ui-graph.md` の「演出と再生」と 8.14「音」に、再生位置の線(`seekPlayback`・ほかの操作が先)を書き足す。

## テスト

- `outputBandPolygon`:
  - `EnvSeries`(3 列)から、点が 6 つの多角形を作る。並びは「上の端を左から右へ」「下の端を右から左へ」。
  - `EnvSeries` でない点列には null を返す。
- 凡例: 音響モードのとき、測定点の項目の印が `rect` になる。今の凡例のテストに足す形でよい。
- 再生位置の時刻を決める部分は、純粋な関数にしてテストする(たとえば `voiceTime(position, durationS, repeats): number`)。
  - 1 回だけ鳴らす 0.6 s の音で、position 0.3 → 0.3、position 0.7 → 0.6(終わりで止める)。
  - くり返す 0.02 s の音で、position 0.05 → 0.01。

## 受け入れ基準

- `npm run check` が通る。`graph.ts` は 400 行以下。
- プレビューで、実験室 → 回路例 → 画面の面 98(id 101)「音の形を決める(ADSR)」を開いて「▶ 発音」を押し、次を確かめる。
  - OUT1 が、包絡線を塗った帯で描かれる(音の面の目標の帯と同じ見た目)。
  - 「表示」で時間を拡大しても、帯で描かれる。
  - 「▶ 発音」で鳴っている間、時刻の線が左から右へ動く。音の長さ(0.6 秒)で右端に着き、そこで止まる。確かめ方: 押してから約 0.3 秒後に `.g-cursor` の x を読み、グラフの真ん中あたりにあること。終わったあとは右端にあること。
  - 観測時間を 1 s に変えて鳴らすと、線は約 1 秒かけて右端に着く。
  - 鳴っている間にグラフをなぞると、音が止まり、線はなぞった位置に移る。
  - 設定で通常モードに戻すと、今までどおりの線になる。
- PC 幅とスマホ幅で 1 枚ずつスクショを撮り、帯が枠からはみ出していないことを確かめる。

## 対象外

- 発音時間・余韻(T271)。
- パズルの音の面のグラフは変えない。

## 実装メモ
- `outputBandPolygon`(graphEnvelope.ts)・`voiceTime`(labVoice.ts)・`MeasureController.seekPlayback` を追加。テスト用の偽 svg document は `src/ui/fakeSvgDoc.ts`。
- プレビューの Browser ペインは requestAnimationFrame が止まるため、rAF を setTimeout に差し替えて確認(線 42→295 を約 0.6 s、約 0.3 s で中央、キーで音が止まり線が移る)。1 s・拡大・スマホ幅の確認は省略。
