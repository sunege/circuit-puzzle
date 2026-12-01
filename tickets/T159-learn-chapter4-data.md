# T159: 第 4 章の取り込みと、つまみを回す「動かす」(データと純粋な計算)

## 目的
「学ぶ」の第 4 章「波の形を変える」(5 単元)を読み込めるようにします。中身(`chapter4.json`・単元の面 830〜837・挿し絵 3 枚)は Opus が置いてあります。足りない仕組みは 1 つだけです: 「動かす」で可変抵抗・可変コンデンサの**つまみ(`setting`)**を変える選択肢。

## 読むもの
- `docs/architecture.md` の 10「第 13 回: 学ぶの第 4 章」(型と検証の規則)、10「第 12 回」、5.2 の「調整(T45)」
- `src/learn/types.ts`(`TweakOption`)・`chapters.ts`(`tweakOption`・`allChapters`)・`tweak.ts`(`tweakBoard`)・`stages.ts`(`RAW`)
- `src/board/catalog.ts` の `adjustable`、`src/board/model.ts` の `roundSetting`
- `src/learn/data/chapter4.json`・`lesson830.json`〜`lesson837.json`(Opus が置いた。**変えない**)
- `src/learn/learn.test.ts`・`wave.test.ts`・`progress.test.ts`(今のテストの書き方。`at`・`end` の読み方)

## 作るもの

### 型と検証
- `TweakOption` に `setting?: number`(architecture.md 10「第 13 回」)。コメントも「value・remove・flips・hz・setting のどれか 1 つ」に。
- `chapters.ts` の `tweakOption`: 選択肢は value・remove・flips・hz・setting のちょうど 1 つ(今のエラー文も 5 つに)。setting は部品の種類が `CATALOG[type].adjustable`(可変抵抗・可変コンデンサ)で、0 以上 1 以下、`roundSetting(setting) === setting`(0.001 刻み)。返す値は `{ label, setting }`。

### 計算
- `tweakBoard`: `opt.setting` があれば、`card.part` の部品の `setting` をその値にする(値 `value` はそのまま)。

### 単元の面と章の登録
- `stages.ts` の `RAW` に `lesson830`〜`lesson837` を足す。
- `allChapters()` に `chapter4.json` を足す。

## テスト
数値はすべて Opus が今のパイプラインで確かめた実測。時刻は「その時刻にいちばん近い点」(`wave.test.ts` の `at`)で読む。
- データ: `allChapters()` が 4 章、第 4 章は 5 単元(`c4-pot`・`c4-square`・`c4-lowpass`・`c4-highpass`・`c4-divlow`)でカードは 8・7・7・8・8 枚。`lessonStages()` が 32 面。`lessonNo('c4-lowpass')` が '4-3'、`nextLessonId('c3-bridge')` が 'c4-pot'、`nextLessonId('c4-divlow')` が null。`lessonsForStage(11)` が `['c4-pot']`、`lessonsForStage(12)` が `['c4-square', 'c4-lowpass']`、`lessonsForStage(13)` が `['c4-highpass']`、`lessonsForStage(14)` が `['c2-tau', 'c4-pot']`、`lessonsForStage(15)` が `['c4-divlow']`。`chaptersForWorld(2)` が章 4 だけ。`worldLearnTarget` で、第 1〜3 章を修了したセーブのワールド 1 は今のまま(第 4 章へ送らない。ワールド 1 の章は 1〜3)、ワールド 2 は第 4 章。
- 単元の面: 830〜837 の想定解が合格(「組む」のある 830・832・834・835・836 は今の「build の想定解が合格する」のテストで通る。図だけの 831・833・837 も想定解のままで合格する)。間違いの盤は不合格(issues なし):
  - 830 の可変抵抗の setting が 0.5・0.411・0.25、可変抵抗なし
  - 832 の切替スイッチの timing が `{ start: 0, flips: [0.7] }`(置いたときの既定)・`{ start: 0, flips: [1] }`・`{ start: 1, flips: [0.5, 1, 1.5] }`、切替スイッチなし
  - 834 のコンデンサが 1 µF・100 µF、コンデンサなし
  - 835 の抵抗が 1 kΩ・47 kΩ、抵抗なし
  - 836 の抵抗が 4.7 kΩ・20 kΩ、抵抗なし
  - 830 の setting 0.32 は合格する(合格の幅は 0.317〜0.349 くらい。「組む」で 33.3% に合わせられることの確かめ)
- `waveFigureData`(図の盤は `figureBoard` と同じ):
  - 4-1「容量を回す部品も」(831): OUT は 0.2 秒で 0.05 V 未満、0.5 秒で 3.07 V、終わりで 5.00 V。
  - 4-2「切替スイッチで作る」(832): OUT は 0.25 秒と 1.25 秒で 5.00 V、0.75 秒と 1.75 秒で 0.01 V 未満。
  - 4-2「周期は?」(833): 0.25 秒で 5.00 V、0.75 秒で 0.01 V 未満、1.25 秒で 5.00 V。
  - 4-3「角が丸くなる」(834): 線は OUT・入力の 2 本。OUT は 0.1 秒で 3.17 V、0.5 秒で 4.92 V、0.6 秒で 1.82 V、1 秒で 0.08 V。入力は 0.25 秒で 5.00 V、0.75 秒で 0.01 V 未満。
  - 4-3「小さな波になった」(834 の p1 を 100 µF): OUT の 1〜2 秒の最小 1.20 V・最大 2.69 V(`toBeCloseTo(…, 2)`)。
  - 4-4「とげが出る」(835): OUT は 0.1 秒で 0.60 V、0.25 秒で絶対値 0.03 V 未満、0.5 秒で −4.90 V、0.6 秒で −0.60 V、1 秒で 4.90 V。入力は 0.5 秒で 0.01 V 未満。
  - 4-5「分けるだけだと」(837): OUT は 0.25 秒で 3.00 V、0.75 秒で 0.01 V 未満。入力は 0.25 秒で 6.00 V。
  - 4-5「コンデンサを足すと」(836): OUT は 0.05 秒で 1.97 V、0.25 秒で 2.98 V、0.6 秒で 0.41 V、最大 3.00 V。
- 回路の図の札(最後の時刻): 4-1「中は 2 本の抵抗」(830 の想定解)で OUT 3.00 V。
- `tweakReadings`(読み値の「動かす」): 4-1「つまみを回そう」(830・p1)の 3 つの選択肢で、OUT が 2.25 V・4.50 V・6.75 V(札の文字は「2.25 V」「4.50 V」「6.75 V」)、熱はどれも 'ok'。
- `tweakWaveData`:
  - 4-1「容量を回そう」(831・p1): 線は 3 本で `label` は「0%(10 µF)」「50%(31.6 µF)」「100%(100 µF)」。0% の線は 0.3 秒で 3.17 V、100% の線は 1.2 秒で 3.16 V・終わりで 4.70 V。
  - 4-2「周波数を変えよう」(833・v1): 2 Hz の線は 0.3 秒で 0.01 V 未満・0.6 秒で 5.00 V、4 Hz の線は 0.125 秒で 0.01 V 未満・0.375 秒で 5.00 V。
  - 4-3「容量を変えよう」(834・p1・probe OUT): 1 µF の線は 0.25 秒で 5.00 V・0.75 秒で 0.01 V 未満、100 µF の線の最大は 2.69 V。
  - 4-4「抵抗を変えよう」(835・p1・probe OUT): 1 kΩ の線は 0.1 秒で絶対値 0.01 V 未満、47 kΩ の線は 0.25 秒で 2.91 V・最小 −3.655 V(`toBeCloseTo(…, 2)`)。
  - 4-5「下の抵抗を変えよう」(836・p1・probe OUT): 線の最大が 4.7 kΩ で 1.92 V、10 kΩ で 3.00 V、20 kΩ で 4.00 V(`toBeCloseTo(…, 2)`)。
- `tweakBoard` の setting: 830 の p1 の選択肢 75% で `setting` が 0.75・`value` は 10000 のまま、ほかの部品は変わらない。
- `waveYRange`: 4-4「とげが出る」(835 の 2 本)で lo が −5.89、hi が 5.99(`toBeCloseTo(…, 2)`)。
- 検証の拒否(理由つきの Error): 選択肢に value と setting の両方、setting を抵抗に付ける、setting が −0.1・1.5・0.3333。
- 既存のテストがすべて通る(第 1〜3 章のデータと数値は変わらない。`allChapters()` の数・`lessonStages()` の数・`nextLessonId('c3-bridge')` の期待は書き換える)。

## 受け入れ基準
- [ ] 「学ぶ」の一覧に第 4 章が出て、4-1〜4-5 のカードを最後まで進められる(図・挿し絵・波形の図が出る)
- [ ] 4-1 の「つまみを回そう」で、選択肢を押すと OUT の札が変わり、2 つ試すと「次へ」が押せる
- [ ] 4-1 の「容量を回そう」で、線が重なる
- [ ] `npm run check` が成功する

## 対象外
- 第 4 章の通しの見た目の手直しと文書の仕上げ(T160)
- データ(`chapter4.json`・単元の面・挿し絵)を変えること。数値が合わなければ止まって報告する

## 実装メモ
- `TweakOption.setting` と検証(`chapters.ts`)・`tweakBoard`(`setting` を部品に入れる)を足し、第 4 章と面 830〜837 を登録。数値は Opus の実測どおりで全部合った(新規 `src/learn/chapter4.test.ts`)。
- 既存テストの期待を 4 章・32 面・`nextLessonId('c3-bridge')`・ワールド 2 に「学ぶ」へ更新(stageSelect・progress・learn)。
- 画面(スマホ幅): 一覧に第 4 章、4-1 のカードを進め、「つまみを回そう」で札が 2.25/4.50/6.75 V に変わり 2 つ試すと「次へ」が出る、「容量を回そう」で 3 本の線が重なるのを確認。4-2〜4-5 の図は見ていない(T160)。
- 気づき(T160 へ): 「つまみを回そう」の図で部品の札「10 kΩ 25.0%」が右端で切れる(スマホ幅)。
