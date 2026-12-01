# T156: 第 3 章の取り込みと、周波数を変える「動かす」(データと純粋な計算)

## 目的
「学ぶ」の第 3 章「交流と整流」(5 単元)を読み込めるようにします。中身(`chapter3.json`・単元の面 820〜829・挿し絵 3 枚)は Opus が置いてあります。足りない仕組みは 2 つだけです: 「動かす」で交流電源の**周波数**を変える選択肢(`hz`)と、0 V より下に行く線のための**縦軸の下の余白**。

## 読むもの
- `docs/architecture.md` の 10「第 12 回: 学ぶの第 3 章」(型と検証の規則)、10「第 11 回」の型と検証、8.15
- `src/learn/types.ts`(`TweakOption`)・`chapters.ts`(`tweakOption`・`allChapters`)・`tweak.ts`(`tweakBoard`)・`wave.ts`(`waveYRange`)・`stages.ts`(`RAW`)
- `src/learn/data/chapter3.json`・`lesson820.json`〜`lesson829.json`(Opus が置いた。**変えない**)
- `src/learn/learn.test.ts`・`wave.test.ts`(今のテストの書き方。`at`・`end` の読み方)

## 作るもの

### 型と検証
- `TweakOption` に `hz?: number`(architecture.md 10「第 12 回」)。コメントも「value・remove・flips・hz のどれか 1 つ」に。
- `chapters.ts` の `tweakOption`: 選択肢は value・remove・flips・hz のちょうど 1 つ(今のエラー文も 4 つに)。hz は部品の type が `acSource` で、0 より大きく 1000 以下。返す値は `{ label, hz }`。

### 計算
- `tweakBoard`: `opt.hz` があれば、`card.part` の部品の `params` を `{ ...params, hz: opt.hz }` にする(振幅などはそのまま)。
- `waveYRange`: lo が 0 より小さいときは、下にも余白を足す(`span = hi − lo` を余白の前に求め、`lo − span × 0.1`・`hi + span × 0.1`)。lo が 0 のときは今のまま(第 2 章の図の軸は変わらない)。

### 単元の面と章の登録
- `stages.ts` の `RAW` に `lesson820`〜`lesson829` を足す。
- `allChapters()` に `chapter3.json` を足す。

## テスト
数値はすべて Opus が今のパイプラインで確かめた実測。時刻は「その時刻にいちばん近い点」(`wave.test.ts` の `at`)で読む。電流は A。
- データ: `allChapters()` が 3 章、第 3 章は 5 単元(`c3-ac`・`c3-diode`・`c3-halfwave`・`c3-smooth`・`c3-bridge`)でカードは 8・7・7・8・8 枚。`lessonStages()` が 24 面。`lessonNo('c3-smooth')` が '3-4'、`nextLessonId('c2-discharge')` が 'c3-ac'、`nextLessonId('c3-bridge')` が null。`lessonsForStage(8)` が `['c3-diode', 'c3-halfwave']`、`lessonsForStage(9)` が `['c3-smooth']`、`lessonsForStage(33)` と `lessonsForStage(10)` が `['c3-bridge']`。`chaptersForWorld(1)` に章 1・2・3 が入る。
- 単元の面: 820〜829 の想定解が合格(「組む」のある 821・822・824・825・826 は今の「build の想定解が合格する」のテストで通る。図だけの 820・823・827・828・829 も想定解のままで合格する)。間違いの盤は不合格(issues なし):
  - 821 の抵抗が 4.7 kΩ・20 kΩ、抵抗なし
  - 822 のダイオードなし、ダイオードを逆向き(`{ id: 'p1', type: 'diode', x: 10, y: 3, rot: 180 }`)
  - 824 のダイオードなし、逆向き(`{ x: 8, y: 8, rot: 180 }`)
  - 825 のコンデンサが 100 µF・330 µF、コンデンサなし
  - 826 のダイオードなし、逆向き(`{ x: 4, y: 8, rot: 90 }`)
- `waveFigureData`(図の盤は `figureBoard` と同じ):
  - 3-1「交流のグラフ」(820): 0.025 秒で 5.00 V、0.075 秒で −5.00 V。
  - 3-1「交流でも分圧」(821): 線は OUT・入力の 2 本。OUT は 0.05 秒で 2.50 V・0.15 秒で −2.50 V、入力は 0.05 秒で 5.00 V。
  - 3-3「半分だけ残る」(824): OUT は 0.025 秒で 4.26 V・0.075 秒で 0.01 V 未満、入力は 0.075 秒で −5.00 V。
  - 3-3「逆向きにすると?」の 828: OUT は 0.075 秒で −4.26 V、0.025 秒で絶対値 0.01 V 未満。
  - 3-4「リップルは?」(825、OUT だけ): 0.4 秒以降の最大 3.99 V・最小 3.66 V(`toBeCloseTo(…, 2)`)。
  - 3-4「もっと平らにするには?」(825 の p1 を 100 µF): 0.4 秒以降の最大 4.23 V・最小 1.89 V。
  - 3-5「全波整流」(826): 0.025 秒と 0.075 秒で 3.53 V、0.05 秒で 0.01 V 未満、終わりで 3.53 V。
  - 3-5「1 個たりないと?」と同じ盤(826 の `show: 'fixed'`): 0.025 秒で 3.53 V、0.075 秒で 0.01 V 未満。
  - 3-5「平らにしやすい」(827): 0.4 秒以降の最大 3.26 V・最小 3.14 V。
- 電流計の値(回路の図の札と同じ最後の時刻): 822 の想定解で OUT 4.26 V・電流 4.26 mA、823 で OUT と電流が 0(絶対値 1e-6 未満)。
- `tweakWaveData`:
  - 3-1「周波数を変えよう」(820・v1): 線は 3 本で `label` は「5 Hz」「10 Hz」「20 Hz」。5 Hz の線は 0.05 秒で 5.00 V・0.1 秒で 0.01 V 未満、10 Hz の線は 0.025 秒で 5.00 V、20 Hz の線は 0.0125 秒で 4.99 V・0.05 秒で 0.01 V 未満。振幅(5 V)は 3 本とも変わらない(最大が 4.98 V より大きい)。
  - 3-4「容量を変えよう」(825・p1・probe OUT): 線は OUT の 3 本だけ。
- `tweakBoard` の hz: 820 の v1 の `params` が `{ amplitude: 5, hz: 20 }` になり、ほかの部品は変わらない。
- `waveYRange`: 820 の線で lo が −6.0、hi が 6.0(`toBeCloseTo(…, 1)`)。828 の OUT の線で lo が −4.68、hi が 0.43(`toBeCloseTo(…, 2)`)。第 2 章の 810 の線は今までどおり lo が 0。
- 検証の拒否(理由つきの Error): 選択肢に value と hz の両方、hz を抵抗に付ける、hz が 0・2000。
- 既存のテストがすべて通る(第 1・2 章のデータと数値は変わらない。`allChapters()` の数・`lessonStages()` の数・`nextLessonId('c2-discharge')` の期待は書き換える)。

## 受け入れ基準
- [ ] 「学ぶ」の一覧に第 3 章が出て、3-1〜3-5 のカードを最後まで進められる(図・挿し絵・波形の図が出る)
- [ ] 3-1 の「周波数を変えよう」で、選択肢を押すと線が重なり、2 つ試すと「次へ」が押せる
- [ ] 交流の波形の図(3-1「交流のグラフ」)で、谷が下の枠に付かない
- [ ] `npm run check` が成功する

## 対象外
- 第 3 章の通しの見た目の手直しと文書の仕上げ(T157)
- データ(`chapter3.json`・単元の面・挿し絵)を変えること。数値が合わなければ止まって報告する

## 実装メモ
