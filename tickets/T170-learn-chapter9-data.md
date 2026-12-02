# T170: 第 9 章の取り込みと波形の図の `fromS`

## 目的
「学ぶ」の第 9 章「増幅」(8 単元)を読み込めるようにし、波形の図に「この時刻から描く」(`fromS`)を足します。中身(`chapter9.json`・単元の面 870〜879・挿し絵 3 枚)は Opus が置いてあります。増幅の回路は結合コンデンサが空の状態から始まり、最初の 1〜2 秒に大きな動きが入るので、図と「動かす」の波形をその後ろだけで描けるようにします。

## 読むもの
- `docs/architecture.md` の 10「第 18 回: 学ぶの第 9 章」、10「第 11 回」(波形の図の型と `wave.ts`)、「第 17 回」
- `src/learn/types.ts`(`WaveFigure`・`LessonCard` の tweak)、`src/learn/validate.ts`(`wave`)、`src/learn/chapters.ts`(tweak の検証・`allChapters`)、`src/learn/stages.ts`(`RAW`)
- `src/learn/wave.ts`(`WaveData`・`waveFigureData`・`tweakWaveData`)、`src/sim/probe.ts` の `sampleUniform`
- `src/ui/learnWave.ts`(`waveSvg`・`waveFigureEl`)、`src/ui/learnWavePlace.ts`(`timeTicks`)、`src/ui/screens/learnTweakWave.ts`
- `src/learn/data/chapter9.json`・`lesson870.json`〜`lesson879.json`(Opus が置いた。**変えない**)
- `src/learn/chapter8.test.ts`(テストの書き方)、`learn.test.ts`・`progress.test.ts`・`chapter8.test.ts`・`src/ui/screens/stageSelect.test.ts`(数が変わるテスト)

## 作るもの

### 波形の図の `fromS`
- 型: `WaveFigure` に `fromS?: number`。tweak のカードに `fromS?: number`(`view: 'wave'` のときだけ)。
- 検証: `fromS` は 0 より大きく、面の `durationS` より小さい数。`WaveFigure` の印(`marks`)の `t` は `fromS` 以上(`fromS` がないときは今までどおり 0 以上)。tweak で `view` が `'wave'` でないのに `fromS` があれば不正。
- 計算(`wave.ts`): `WaveData` に `startS: number`(`fromS` がなければ 0)。`times` は startS〜durationS を等間隔に `WAVE_POINTS` 個、`values` はその時刻の値(シミュレーションの結果から線形補間。今の `sampleUniform` と同じ考え方で、範囲だけ startS から)。`fromS` がない図・「動かす」の結果は今と同じ(第 2〜8 章のテストの数値が変わらない)。
- 描画: `waveSvg` の入力に `startS`(省くと 0)。横の位置は `(t − startS) ÷ (durationS − startS)`。目盛りは `timeTicks(startS, durationS)`(今の `timeTicks(durationS)` は `timeTicks(0, durationS)` と同じ目盛り)。読み上げの文は「時間のグラフ(2〜3 秒)」のように startS から。`waveFigureEl` と `tweakWaveCard` は `WaveData` の `startS` を渡す。
- `docs/architecture.md` の第 11 回(または 8.15)の型と関数の説明に `fromS`・`startS`・`timeTicks(startS, durationS)` を書き足す。

### 単元の面と章の登録
- `stages.ts` の `RAW` に `lesson870`〜`lesson879` を足す(869 と 880 の間)。
- `allChapters()` に `chapter9.json` を足す。

### 既存のテストの期待を書き換える
Opus が登録して `npm run check` を回したとき、落ちたのは次の 4 件だけだった(`fromS` はまだ無視される状態で)。
- `learn.test.ts`: `allChapters()` が 9 章、`lessonStages()` が 78 面。
- `chapter8.test.ts`: `nextLessonId('c8-two')` が `'c9-bias'`。
- `progress.test.ts`: 「全部修了 → 最後の章」の最後の章が 9。
- `stageSelect.test.ts`: 見出しに「学ぶ」が出るのはワールド 1〜7(テストの名前も直す)。

## テスト

### `fromS`(`wave.test.ts` など)
- `fromS` のある図: `startS` が fromS、`times[0]` が fromS、最後が durationS、点の数は `WAVE_POINTS`。同じ図で `fromS` を省いたものと、同じ時刻の値がほぼ同じ(`toBeCloseTo(…, 2)`。例: 872 の想定解の OUT の 1.5 秒)。
- 「動かす」の `fromS` も同じ。
- 検証: `fromS` が 0 以下・durationS 以上、印の `t` が fromS より前、`view` が 'wave' でない tweak の `fromS` は、理由つきで不正。
- `timeTicks(2, 3)` が 2〜3 の目盛り(端を含む)、`timeTicks(0, 3)` が今の `timeTicks(3)` と同じ。

### 第 9 章(新規 `src/learn/chapter9.test.ts`)
数値はすべて Opus が今のパイプラインで確かめた実測。時刻は「その時刻にいちばん近い点」で読む(`at` は `(t − startS) ÷ (durationS − startS)` で点を選ぶように書く)。「範囲」は startS〜durationS(図に `fromS` がなければ面の `judge.fromS`、それもなければ 0 から)の点。とくに書かなければ `toBeCloseTo(…, 2)`。`fromS` のある図は点の間隔が変わるので、揺れの大きさ((最大 − 最小) ÷ 2)は `toBeCloseTo(…, 1)` で比べる。
- データ: 第 9 章は 8 単元(`c9-bias`・`c9-follower`・`c9-couple`・`c9-bypass`・`c9-twostage`・`c9-pushpull`・`c9-diff`・`c9-power`)、カードは `[11, 9, 9, 10, 8, 13, 9, 8]` 枚。`lessonNo('c9-pushpull')` が '9-6'、`nextLessonId('c9-power')` が null。`lessonsForStage` は 50 → `c9-bias`、51 → `c9-follower`、52 → `c9-couple`、53 → `c9-bypass`、54 → `c9-twostage`、55・56 → `c9-pushpull`、57 → `c9-diff`、58 → `c9-power`。`chaptersForWorld(7)` の id が `[9]`、`worldLearnTarget(chaptersForWorld(7), createInitialSave()).id` が 9。
- 単元の面(想定解は `withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires)`): 870〜879 のどれも想定解が合格し、`issues`・`burned`・`hot` が空。固定部品だけの盤は不合格(issues なし)。間違いの盤は不合格: 870 の p2 を 2.2 kΩ、872 の p2 を 1 µF と 100 µF、873 の p1 を 100 µF、874 の p1 を 1 µF、878 の p1 を 4.7 kΩ と 22 kΩ。
- `waveFigureData`(カードの題で図を探す。`answerFigure` も):
  - 9-1「真ん中が 0 V の信号」(870 の p1 を外す・OUT): 全部の点が 8.99 より大きい。
  - 9-1「1.55 V に乗った揺れ」(870・入力・ベース・エミッタ): 0.5〜1 秒でベースの最大 1.73・最小 1.37、エミッタの (最大 + 最小) ÷ 2 が 0.85。
  - 9-1「OUT は 5 V を真ん中に」(870・OUT): 0.5〜1 秒で最小 4.19・最大 5.88。
  - 9-1「2.2 kΩ では?」の答えの図(870 の p2 を 2.2 kΩ・ベース): 0.5〜1 秒で最小 0.66・最大 0.97(`toBeCloseTo(…, 1)`)。
  - 9-2「0.7 V 下でついていく」(871・入力・OUT): OUT は 0.125 秒で 5.73、0.375 秒で 2.09。
  - 9-2「220 Ω では?」の答えの図(871 の r2 を 220 Ω・入力・ベース): ベースの最小 2.29・最大 5.05(`toBeCloseTo(…, 1)`)。
  - 9-3「0 V を真ん中に」(872・fromS 1・コレクタ・OUT): `startS` が 1。OUT の最大 0.57・最小 −0.57、コレクタの (最大 + 最小) ÷ 2 が 5.0(どれも `toBeCloseTo(…, 1)`)。
  - 9-3「1 kΩ をつなぐと?」の答えの図(872 の r5 を 1 kΩ・fromS 1・OUT): 揺れの大きさ 0.14(`toBeCloseTo(…, 1)`)。
  - 9-4「220 Ω にすると?」の答えの図(872 の r4 を 220 Ω・fromS 1・コレクタ): 全部の点が 0.9 より小さい。
  - 9-4「直流には 1 kΩ、揺れには 220 Ω」(873・fromS 2・コレクタ): (最大 + 最小) ÷ 2 が 5.2、揺れの大きさ 0.63(`toBeCloseTo(…, 1)`)。
  - 9-4「OUT で見ると」(873・fromS 2・入力・OUT): OUT の揺れの大きさ 0.6(`toBeCloseTo(…, 1)`)。
  - 9-4「落ち着くまで」(873・fromS なし・コレクタ): 0.2 秒で 1.0 より小さい(張りついている)。
  - 9-5「OUT で見ると」(874・fromS 2・OUT): 揺れの大きさ 1.07(`toBeCloseTo(…, 1)`)。
  - 9-5「上下は?」(874・fromS 2): 問いの図の入力は 2.025 秒で 0.01(`toBeCloseTo(…, 3)`)、答えの図の OUT は 2.025 秒で 0.3 より大きい(入力と同じ向き)。
  - 9-6「入力が 0 V で光る」(875・入力・OUT): OUT は 0.25 秒で 0、0.75 秒で 8.79。
  - 9-6「片方だけだと」(876 の q2 を外す・入力・OUT): OUT の最小が −0.01 より大きく、最大 2.30。
  - 9-6「0 V のあたりは?」の答えの図(876・入力・OUT): OUT の最大 2.30・最小 −2.30。入力の絶対値が 0.6 より小さい点では、OUT の絶対値が 0.01 より小さい。
  - 9-6「いつも 0.7 V ずつ」(877・NPN のベース・入力・PNP のベース): 0.125 秒で NPN のベース − 入力が 0.7、0.375 秒で 入力 − PNP のベースが 0.7(`toBeCloseTo(…, 1)`)。
  - 9-6「ひずみが消えた」(877・入力・OUT): OUT の最大 2.99・最小 −2.99。
  - 9-7「OUT で見ると」(878・fromS 1・入力 1・OUT): OUT の揺れの大きさ 0.62(`toBeCloseTo(…, 1)`)。
  - 9-8「OUT で見ると」(879・fromS 2・入力・OUT): OUT の揺れの大きさ 0.6、入力の揺れの大きさ 0.1(`toBeCloseTo(…, 1)`)。
- `tweakWaveData`(範囲はカードの `fromS`、なければ面の `judge.fromS` から):
  - 9-1「下の抵抗を変えよう」(870・p2・OUT): `label` は「2.2 kΩ」「4.7 kΩ」「10 kΩ」。0.5〜1 秒で、2.2 kΩ は最大 9.00・最小 7.75、4.7 kΩ は最小 4.19、10 kΩ は最小 1.77・最大 2.16。
  - 9-2「負荷を変えよう」(871・r2・OUT): `label` は「220 Ω」「1 kΩ」「10 kΩ」。揺れの大きさ 1.38・1.82・1.98。
  - 9-3「出口のコンデンサを変えよう」(872・p2・OUT。fromS なし): 1〜2 秒で、1 µF の揺れの大きさ 0.38、10 µF は 0.57(`toBeCloseTo(…, 1)`)、100 µF は最小が 0.3 より大きい(まだ落ち着いていない)。
  - 9-4「近道のコンデンサを変えよう」(873・p1・OUT・fromS 2): `label` は「なし」「100 µF」「1000 µF」。揺れの大きさ 0.14・0.47・0.63(`toBeCloseTo(…, 1)`)で、この順に大きい。
  - 9-7「まとめた先を変えよう」(878・p1・OUT・fromS 1): `label` は「4.7 kΩ」「10 kΩ」「22 kΩ」。揺れの大きさ 0.65・0.62・0.60(`toBeCloseTo(…, 1)`)で、この順に小さい。
- 既存のテストがすべて通る(第 1〜8 章のデータと数値は変わらない)。

## 受け入れ基準
- [ ] 「学ぶ」の一覧に第 9 章が出て、9-1〜9-8 のカードを最後まで進められる(図・挿し絵・波形の図が出る)
- [ ] `fromS` のある図(9-3「0 V を真ん中に」など)は、横軸が 1 秒(または 2 秒)から始まり、揺れが縦いっぱいに見える。`fromS` のない図(第 2〜8 章)は今までと同じ
- [ ] 9-1 の「組む」(面 870)で、上に 22 kΩ・下に 4.7 kΩ を置くと合格して単元に戻れる
- [ ] `npm run check` が成功する

## 対象外
- 第 9 章の通しの見た目の手直しと文書の仕上げ(T171)
- データ(`chapter9.json`・単元の面・挿し絵)を変えること。数値が合わなければ止まって報告する
- 固定部品を `remove` で外せるようにすること(今の決まりのまま。第 9 章は外す部品を想定解の部品にしてある)

## 実装メモ
- 1649 テスト通過。チケットの数値(第 9 章の波形・「動かす」・間違いの盤)はすべてそのまま合った。`sampleUniform` に `from` を足して流用(線形補間ではなく最も近いステップ。これまでと同じ読み方)。
- 画面確認(スマホ幅・ライト): 一覧に第 9 章と 9-1〜9-8、9-3「0 V を真ん中に」・9-4・9-1 の図は横軸が 1〜3 秒から、2-1 の波形の図は崩れなし、9-4「近道のコンデンサ」の「動かす」の波形は 2〜3 秒。
- 画面で確かめていない: 9-1〜9-8 のカードを最後まで進める操作、9-1 の「組む」(870)の実操作、PC 幅・ダーク。
