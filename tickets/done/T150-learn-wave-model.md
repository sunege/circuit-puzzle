# T150: 波形の図と「動かす」の時刻(データと純粋な計算)

## 目的
第 2 章「スイッチとコンデンサ」から、時間で変わる回路を学びます。第 1 章の図は「最後の時刻の値」だけでしたが、ここからは**時間のグラフ**が要ります。このチケットでは、波形の図(`kind: 'wave'`)・「動かす」の波形(`view: 'wave'`)・スイッチの時刻を変える選択肢(`flips`)の**型・検証・計算**を作り、Opus が置いた第 2 章のデータを読み込めるようにします。画面の描き方は T151・T152 です。

## 読むもの
- `docs/architecture.md` の 10「第 11 回: 学ぶの第 2 章と時間の図」(型と検証の規則)、10「第 10 回」の型、8.15
- `src/learn/types.ts`・`chapters.ts`(`card`・`tweakOption`・`parseChapter`・`allChapters`)・`validate.ts`(`figure`)・`figure.ts`(`figureBoard`・`editParts`)・`tweak.ts`・`stages.ts`
- `src/board/model.ts` の `timingProblem`・`SwitchTiming`、`src/sim/probe.ts` の `readProbe`・`sampleUniform`
- `src/learn/data/chapter2.json`・`lesson810.json`〜`lesson814.json`(Opus が置いた。**変えない**)
- `src/learn/learn.test.ts`・`figure.test.ts`・`format.test.ts`(今のテストの書き方)
- `src/ui/screens/learnFigure.ts`・`learnTweak.ts`(かりの表示を足すところ)

## 作るもの

### 型と検証
- architecture.md 10「第 11 回」の型(`WaveMark`・`WaveFigure`・`LessonFigure` に wave、`TweakOption.flips`、tweak の `view`・`probe`)を `types.ts` に足す。
- 検証は「第 11 回」の「検証」のとおり。`validate.ts` の `figure` に wave を、`chapters.ts` の tweak に `view`・`probe`・`flips` を足す。`set`・`remove` の検証は回路の図と同じものを使う。

### 単元の面と章の登録
- `stages.ts` の `RAW` に `lesson810`〜`lesson814` を足す。
- `allChapters()` に `chapter2.json` を足す(章の id 2。単元の id は全章で重ならない)。

### 計算(`src/learn/wave.ts` を新しく作る。純粋)
- `WAVE_POINTS = 301`(グラフの点の数)。
- `interface WaveLine { label: string; kind: 'voltage' | 'current'; values: Float64Array }`(`values` は `WAVE_POINTS` 個。電流は A のまま)。
- `interface WaveData { durationS: number; times: Float64Array; lines: WaveLine[] }`(`times` は 0〜durationS の等間隔)。
- `waveFigureData(stage, fig: WaveFigure): WaveData`: `figureBoard` の盤(wave でも同じ作り方。`figureBoard` の引数の型を広げてよい)を `evaluateBoard` に通し、`fig.probes`(省けば全部)の測定点を `sampleUniform` で `WAVE_POINTS` 点にする。issues があれば Error。図ごとにメモ化。
- `tweakBoard` を `flips` に対応させる(部品の `timing` を `{ start: 0, flips }` に)。
- `tweakWaveData(stage, card): WaveData`: 選択肢ごとに `tweakBoard` の盤を計算し、`card.probe`(省けば面の最初の測定点)の線を 1 本ずつ並べる(`label` は選択肢の `label`)。カードごとにメモ化。
- `waveYRange(lines: WaveLine[], marks?: WaveMark[]): { lo: number; hi: number }`: 0 と全部の値と印の `v` を含み、上に 1 割ほどの余白(線が上の枠に付かない)。T151・T152 が軸を決めるのに使う(どの選択肢でも同じ軸にするため、tweak では全選択肢の線を渡す)。

### かりの表示(T151・T152 が置き換える)
- `figureEl` の wave は「(波形の図は準備中)」の `p`。
- `view: 'wave'` の tweak は今の読み値の表示のままでよい(T152 が置き換える)。flips の選択肢でも盤と読み値が出ること。

## テスト
数値はすべて Opus が今のパイプラインで確かめた実測。時刻は「その時刻にいちばん近い点」で読む。
- データ: `allChapters()` が 2 章、第 2 章は 4 単元(`c2-time`・`c2-capacitor`・`c2-tau`・`c2-discharge`)。`lessonStages()` が 14 面。`lessonNo('c2-tau')` が '2-3'、`nextLessonId('c1-tester')` が 'c2-time'。`lessonsForStage(6)` が `['c2-capacitor', 'c2-tau']`、`lessonsForStage(14)` が `['c2-tau']`。
- 単元の面: 810〜814 の想定解が合格。間違いの盤は不合格: 810 のスイッチなし・スイッチの時刻 1 秒(既定)、812 のコンデンサが 10 µF・1000 µF、813 の抵抗が 1 kΩ・10 kΩ・47 kΩ、814 の抵抗が 1 kΩ・100 kΩ。
- `waveFigureData`:
  - 2-1「時間のグラフ」(810): 1.4 秒で 0.01 V 未満、1.6 秒で 3.00 V、終わりで 3.00 V。
  - 2-1「何秒で閉じた?」(811): 1.5 秒で 3.00 V、2.5 秒で 4.50 V。
  - 2-3「1 τ で 63%」(812、OUT だけ): 1.5 秒で 3.16 V、終わりで 4.59 V。線は 1 本。
  - 2-2「電流は減っていく」(812、電流だけ): 0.5 秒で 0.500 mA(0.0004995 A)、1.5 秒で 0.184 mA、終わりで 0.041 mA。`kind` は 'current'。
  - 2-3「5 τ たつと?」(812 の p1 を 10 µF): 1.0 秒で 4.97 V、終わりで 5.00 V。
  - 2-4「下がり方」(814): 1 秒で 3.16 V、2 秒で 4.32 V、3 秒で 1.59 V、終わりで 0.585 V。
- `tweakWaveData`:
  - 2-1「閉じる時刻を変えよう」(810・p1): 0.5 秒の線は 0.6 秒で 3.00 V、2.5 秒の線は 2.4 秒で 0.01 V 未満・2.9 秒で 3.00 V。線は 3 本で、`label` は「0.5 秒」「1.5 秒」「2.5 秒」。
  - 2-4「切り替える時刻」(814・s1。固定部品の時刻を変える): 「1・2・3 秒」の線は 2 秒で 1.17 V、3 秒で 3.58 V、終わりで約 1.33 V。
  - 2-3「抵抗を変えよう」(813・p1): 47 kΩ の線の終わりが 1.59 V、4.7 kΩ の線の 1.0 秒が 4.09 V。
  - 2-2「容量を変えよう」(812・p1・probe OUT): 線は OUT の 3 本だけ(電流は入らない)。
- `waveYRange`: 0 を含む。810 の線で hi が 3 V より大きく 3.6 V 以下。印の `v` が線より上なら hi はそれより上。
- 検証の拒否(理由つきの Error): wave の stage が単元の面でない(例 6)、`probes` に面にない label、電圧と電流を混ぜる(812 で probes 省略)、`marks` が 5 個、`t` が durationS より大きい、`t` も `v` もない印、選択肢に value と flips の両方、flips を抵抗に付ける、flips が 0.05 秒(0.1 秒の倍数でない)・観測時間の外、`probe` を `view` なしで付ける、`view` が 'graph'。
- 既存のテストがすべて通る(第 1 章のデータと数値は変わらない。`lessonStages()` の数・`allChapters()` の数の期待は書き換える)。

## 受け入れ基準
- [ ] 「学ぶ」の一覧に第 2 章が出て、2-1〜2-4 のカードを最後まで進められる(波形の図はかりの表示。数値・選ぶ・回路の図・高さの図・挿し絵は出る)
- [ ] 2-1 の「閉じる時刻を変えよう」・2-4 の「切り替える時刻」で、選択肢を押すと盤が出て、2 つ試すと「次へ」が押せる
- [ ] 2-1・2-2 の「組む」で、想定解を組むと合格して単元に戻れる
- [ ] `npm run check` が成功する

## 対象外
- 波形の図の描き方(T151)、「動かす」の波形の描き方(T152)、一覧の章(T153)
- データ(`chapter2.json`・単元の面・挿し絵)を変えること。数値が合わなければ止まって報告する

## 実装メモ
- 型・検証・`src/learn/wave.ts`(`waveFigureData`・`tweakWaveData`・`waveYRange`)を作った。数値は指定どおりすべて一致、データは変えていない。
- `validate.ts` の回路の図の `set`・`remove` を `editFields` に切り出し、wave と共有。
- `figureEl` の wave は `p.learn-wave-todo`(T151 が置き換え)。`view: 'wave'` の tweak は読み値のまま(T152 が置き換え)。
- `waveYRange` は値が全部 0 のとき hi を 1 にする。`tweakWaveData` の線の `label` は選択肢の label。
- ブラウザでの画面確認はしていない(純粋ロジックのチケット)。
