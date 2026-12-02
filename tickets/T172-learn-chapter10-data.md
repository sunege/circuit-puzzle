# T172: 第 10 章の取り込みと、表・時刻・印の線

## 目的
「学ぶ」の第 10 章「論理」(7 単元)を読み込めるようにし、論理の説明に要る 3 つの仕組みを足します。中身(`chapter10.json`・単元の面 890〜899・挿し絵 3 枚)は Opus が置いてあります。

1. **表**(`table`): 真理値表などの小さな表。カードの文の中(ブロック)にも、図(`figure`)としても置ける。
2. **回路の図の時刻**(`CircuitFigure.atS`): 札・電流・電位の色・流れを、最後の時刻ではなく指定の時刻で見せる(論理の面は入力が時間で変わり、最後の時刻はいつも「全部 1」の行になるため)。
3. **波形の図の印の線**(`WaveFigure.probes` に印の名前): 論理の面の測定点は出力だけ(判定が測定点を全部出力として読む)なので、入力 A・B や途中の Ā を、面の**印**(`markers`)の電圧として描けるようにする。

## 読むもの
- `docs/architecture.md` の 10「第 19 回: 学ぶの第 10 章」、10「第 18 回」(`fromS` の書き方)、8.15
- `src/learn/types.ts`(`LessonBlock`・`LessonFigure`・`CircuitFigure`・`WaveFigure`)、`src/learn/validate.ts`(`block`・`figure`・`wave`)、`src/learn/chapters.ts`(`allChapters`)、`src/learn/stages.ts`(`RAW`)
- `src/learn/figure.ts`(`figureReadings`)、`src/learn/wave.ts`(`lineOf`・`waveFigureData`)、`src/judge/judge.ts` の `nearestStepIndex`
- `src/ui/learnCircuit.ts`(`tEnd` を使っている所)、`src/ui/screens/learnFigure.ts`(`figureEl`)、`src/ui/screens/learnCards.ts`(本文のブロックを描く所)、`src/ui/styles/learn.css`
- `src/learn/data/chapter10.json`・`lesson890.json`〜`lesson899.json`(Opus が置いた。**変えない**)
- `src/learn/chapter9.test.ts`(テストの書き方)

## 作るもの

### 1. 表
- 型(`types.ts`): `TableData { head: string[]; rows: string[][]; inputs?: number; hl?: number[]; caption?: string }`。`LessonBlock` に `{ kind: 'table' } & TableData`、`LessonFigure` に `TableFigure = { kind: 'table' } & TableData` を足す(図として置けるのは text・choice・number の `figure`、choice の `answerFigure` と選択肢の `figure`)。
- 検証(`validate.ts`。ブロックと図で同じ関数): `head` は 1〜6 個・各 1〜12 文字。`rows` は 1〜8 行・各行は `head` と同じ数・各マスは 1〜10 文字。`inputs`(左から何列が入力か。そこに区切りの線を引く)は 1 以上 `head.length − 1` 以下の整数。`hl`(目立たせる行の番号、0 から)は重ならない有効な番号。`caption` は文字列。どれも外れたら理由つきで不正。
- 描画(新規 `src/ui/learnTable.ts` の `tableEl(t: TableData)` → `table.learn-table`): `thead` に `head`、`tbody` に `rows`。ちょうど `'1'` のマスは `.bit-1`、`'0'` のマスは `.bit-0`(電位の色に合わせて 1 は暖色・0 は寒色の薄い地。ライトとダークの両方で読める)。`inputs` の列の右に `.learn-table-split`(太めの縦線)。`hl` の行は `.hl`(薄い地)。図のときは `figure.learn-figure.learn-table-fig` に入れて `caption` を `figcaption`、ブロックのときは本文の流れに置き、`caption` は表の下に小さく。読み上げは表のままでよい。
- 幅: スマホ幅(375 px)で 5 列の表(10-7「3 つを足す(全加算器)」)がはみ出さない。マスの文字は折り返さず、表は中央寄せ。
- CSS は `learn.css`(400 行に近ければ `learnTable.css` に分ける)。

### 2. 回路の図の時刻 `atS`
- 型: `CircuitFigure.atS?: number`。
- 検証: 0 以上 `durationS` 以下の数。`readings`・`currents`・`potential`・`flow` のどれもないのに `atS` があれば不正(「atS は readings・currents・potential・flow と一緒に使います」)。
- 計算: `figureReadings(stage, board, evaluation, atS?)` は `atS` があれば `nearestStepIndex(sim.times, atS)` のステップの値(なければ今までどおり最後の値)。
- 描画(`learnCircuit.ts`): 今の `tEnd` を `t = fig.atS ?? tEnd` にして、電位の色(`layer.setTime(t)`)・流れ(`runFlow(svg, source, t)`)・電流の札(`currentNotes(…, t)`)・札(`figureReadings(…, fig.atS)`)に渡す。`atS` のない図(第 1〜9 章)は今と同じ。

### 3. 波形の図の印の線
- `WaveFigure.probes` の各名前は、面の測定点の `label` か、面の印(`markers`)の `label`。どちらでもなければ不正(今の検証に足す)。測定点と印の両方にある名前(OUT など)は測定点として読む。
- 計算(`wave.ts` の `lineOf`): 名前が `ev.probeLabels` になければ、その印の格子点の節点(`ev.pointNodes[`${x},${y}`]`)の電圧を `readProbe(sim, { kind: 'voltage', node })` で読み、`kind: 'voltage'` の線にする。節点がなければ(印が回路につながっていない)エラー。
- 「動かす」の `probe` は今のまま(測定点だけ)。

### 単元の面と章の登録
- `stages.ts` の `RAW` に `lesson890`〜`lesson899` を足す(889 のあと)。
- `allChapters()` に `chapter10.json` を足す。

### 既存のテストの期待を書き換える
Opus が(新しい仕組みを外した写しで)登録して `npm run check` を回したとき、落ちたのは次の 6 件だけだった。
- `learn.test.ts`「章・単元・面が通る」: `allChapters()` が 10 章、`lessonStages()` が 88 面。
- `learn.test.ts`「answerFigure」「面・部品・値」: 「無い面」として使っていた 899 が単元の面になったので、使っていない **815** にする。
- `chapter9.test.ts`: `nextLessonId('c9-power')` が `'c10-bits'`。
- `progress.test.ts`「全部修了 → 最後の章」: 最後の章が 10。
- `stageSelect.test.ts`: 見出しに「学ぶ」が出るのはワールド 1〜8(全部のワールド。テストの名前も直す)。

`docs/architecture.md` の 8.15 と 10「第 19 回」に、`TableData`・`tableEl`・`atS`・印の線を書き足す。

## テスト

### 仕組み(`validate`・`wave`・`figure` のテスト。置き場所は既存のテストに合わせる)
- 表: 正しい表(ブロック・図)が通る。行の長さが `head` と違う、9 行、`inputs` が 0 や `head.length`、`hl` が範囲外・重なり、空の `head`、11 文字のマスは、理由つきで不正。
- `atS`: −0.1・`durationS + 0.1`、`readings` などのない図の `atS` は不正。`figureReadings` は 890 の想定解の盤で、`atS` 0.25 なら OUT が `'4.55 V'`、`atS` 1.25 なら `'0 V'`、`atS` なしなら最後の値(`'4.55 V'`)。
- 印の線: 面にない名前は不正。`waveFigureData` で、印の線は `kind: 'voltage'`、点の数は `WAVE_POINTS`。測定点の OUT と印の OUT(同じ点)は同じ値。

### 第 10 章(新規 `src/learn/chapter10.test.ts`)
数値はすべて Opus が今のパイプラインで確かめた実測。時刻は「その時刻にいちばん近い点」で読む(`at` は 9 章のテストと同じ書き方)。とくに書かなければ `toBeCloseTo(…, 2)`。
- データ: 第 10 章は 7 単元(`c10-bits`・`c10-diode`・`c10-transistor`・`c10-cmos`・`c10-nand`・`c10-latch`・`c10-adder`)、カードは `[10, 10, 10, 8, 7, 8, 10]` 枚。`lessonNo('c10-latch')` が `'10-6'`、`nextLessonId('c10-adder')` が null。`lessonsForStage`: 60・61 → `c10-diode`、62・63・64 → `c10-transistor`、65・66・67 → `c10-cmos`、68 → `c10-nand`、69 → `c10-latch`、70・71 → `c10-adder`。`c10-bits` の `stages` は空。`chaptersForWorld(8)` の id が `[10]`、`worldLearnTarget(chaptersForWorld(8), createInitialSave()).id` が 10。
- 単元の面(想定解は `withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires)`): 890〜899 のどれも `judge.type` が `'logic'` で、想定解が合格し、`issues`・`burned`・`hot` が空。固定部品だけの盤はどれも不合格(issues なし)。間違いの盤は不合格: 890 の p1 を 100 kΩ と 1 MΩ、892 の p4 を 100 kΩ、893 の r2 を 2.2 MΩ、896 の p2 を外す、898 の p1 を外す、899 の p2 を外す。890 の p1 を 1 kΩ にしても合格。
- 論理の値(想定解。行の時刻 `atS` に最も近いステップの電圧。`judge.logic` か `readProbe` で): 890 の OUT は 4.55(1 の行)・0(0 の行)。891 の OUT は 4.30(最後の行だけ 0)。892 の OUT は 1 行目 4.78、ほかは 0.70〜0.71(`toBeCloseTo(…, 1)`)。893 の OUT は 0.20・0.20・0.20・4.89。894 の OUT は 0.40・4.89・4.89・4.89。895 の OUT は 0・0・5・5。896 の OUT は 0・0・0・5。897 の OUT は 5・5・5・0。898 の Q は 5・5・0・0、Q̄ は 0・0・5・5。899 の S は 0・5・5・0、C は 5・0・0・0。
- `waveFigureData`(カードの題で図を探す。`answerFigure` も):
  - 10-1「0 と 1 で考える」(890・印 A): A は 0.25 秒で 5、1.25 秒で 0。
  - 10-1「1 MΩ では?」の答えの図(890 の p1 を 1 MΩ・A と OUT): OUT の最大 0.455(`toBeCloseTo(…, 2)`)、1.25 秒で 0。
  - 10-1「表は時間に並んでいる」(891・印 A と B): B は 0.25 秒で 5、0.75 秒で 0、1.25 秒で 5、1.75 秒で 0。
  - 10-2「OR の真理値表」(891・OUT): 0.25 秒で 4.30、1.95 秒で 0。
  - 10-3「逆にする(NOT)」(893 の p1・p2 を外す・A と OUT): OUT は 0.25 秒で 0.20、1.25 秒で 4.89。
  - 10-3「A だけ 1 なら?」の答えの図(894・OUT): 0.75 秒で 4.89。
  - 10-4「N だけでは」(895 の p1 を外す・A と OUT): OUT の最大が 0.01 より小さい。
  - 10-5「入力をまとめると NOT」(897・印 A と Ā): Ā は 0.25 秒で 0、1.25 秒で 5。
  - 10-6「R を押すと?」の答えの図(898・Q と Q̄): Q は 0.1 秒で 0、0.45 秒で 5、1.25 秒で 5、1.45 秒で 0。Q̄ は 0.1 秒で 5、1.45 秒で 5。
  - 10-6「波形で見る」(898・印 S と R・Q): S は 0.45 秒で 5、0.75 秒で 0。R は 1.45 秒で 5。
  - 10-7「グラフで見る」(899・C と S): C は 0.25 秒で 5、0.75 秒で 0。S は 0.25 秒で 0、0.75 秒で 5、1.75 秒で 0。
- `atS` の図(`figureEvaluation` の `sim` で、`nearestStepIndex(times, atS)` の電圧): 10-2「どれかで 1(OR)」(891・1.375 秒)で OUT 4.30・B 5・A と C 0。10-2「ぜんぶで 1(AND)」(892・0.375 秒)で OUT 0.71(`toBeCloseTo(…, 1)`)。10-4「P を上に(CMOS)」(895・1.25 秒)で OUT 5。10-4「CMOS の NOR」(896・1.75 秒)で OUT 5。10-6「はなしても Q は 1」(898・0.95 秒)で Q 5・Q̄ 0。
- `tweakWaveData`:
  - 10-1「抵抗を変えよう」(890・p1・OUT): `label` は「10 kΩ」「100 kΩ」「1 MΩ」。0.25 秒で 4.55・2.50・0.455。
  - 10-2「引き上げを変えよう」(892・p4・OUT): `label` は「4.7 kΩ」「100 kΩ」。0.1 秒で 4.78・2.50。
  - 10-3「ベースの抵抗を変えよう」(893・r2・OUT): `label` は「22 kΩ」「220 kΩ」「2.2 MΩ」。0.75 秒で 0.20・0.69・4.47(`toBeCloseTo(…, 1)`)。
- 既存のテストがすべて通る(第 1〜9 章のデータと数値は変わらない)。

## 受け入れ基準
- [ ] 「学ぶ」の一覧に第 10 章が出て、10-1〜10-7 のカードを最後まで進められる(図・表・挿し絵・波形の図が出る)
- [ ] 真理値表(10-1「真理値表」、10-3「NOR と NAND の表」、10-7「3 つを足す(全加算器)」など)が、スマホ幅で 1 と 0 の色分け・入力の区切りの線・目立たせた行つきで読める
- [ ] `atS` の図(10-2「どれかで 1(OR)」・10-4「P を上に(CMOS)」など)で、電位の色がその時刻の入力に合う(B だけ赤、など)
- [ ] 印の線の図(10-1「表は時間に並んでいる」の A・B、10-5「入力をまとめると NOT」の A・Ā)が描ける
- [ ] 10-1 の「組む」(面 890)で、点線に 10 kΩ を置くと合格し、真理値表の見出しが出て、単元に戻れる
- [ ] `npm run check` が成功する

## 対象外
- 第 10 章の通しの見た目の手直しと文書の仕上げ(T173)
- データ(`chapter10.json`・単元の面・挿し絵)を変えること。数値が合わなければ止まって報告する
- パズルの面(60〜71)を変えること(面 66・67 が FET(P)だけで合格してしまう件は別に扱う)

## 実装メモ
- 表の検証は `validate.ts` が 400 行に近づくので `validateTable.ts` に分けた(`tableOf`)。CSS は `learnTable.css`(`index.css` に import)。
- 印の線は `wave.ts` の `lineOf` が測定点になければ `markerLine` で印の節点を読む(「動かす」の `probe` も同じ `lineOf` を通るが、検証は測定点のみのまま)。
- 既存テスト 6 件はチケットどおりに書き換えた。ticket の数値はすべて実測どおりで、仕様の食い違いはなかった。
- 確認: 第 10 章の 63 枚を `renderCard` で描いてエラーなし。375 px で全加算器の表(5 列)はあふれず、ライト・ダークとも 1/0 の色が読める。`hl` の行は上下の線で囲む。
