# T293: I-V のグラフ

## 目的
実験室のグラフの種類に「I-V」を足し、カーブトレーサーの線(T292 の `Evaluation.ivCurves`)を描く。トランジスタは 5 本の線に段の札を付ける。仕様は `docs/spec/3.60-curve-tracer.md` の「I-V のグラフ」。

## 読むもの
- `docs/spec/3.60-curve-tracer.md`
- `docs/arch/ui-lab-sound.md` の「XY 表示」と、グラフの種類・表示の操作の段落
- `src/ui/graphXy.ts`(これを手本にする)・`src/ui/labView.ts`(`GraphMode`・`effectiveMode`)・`src/ui/screens/graphModeButton.ts`
- `src/sim/tracer.ts` の `IvCurve`

## 作るもの
- `GraphMode` に `'iv'`(表記「I-V」、短い表記も「I-V」)。`effectiveMode` は盤にトレーサーがないとき `'iv'` を `'wave'` にする(引数の足し方は任せる)。グラフの種類のボタンはトレーサーがあるときだけ「I-V」を出す。
- **自動で切り替える**: 盤のトレーサーが 0 → 1 個になったとき、I-V にする(置いた・貼り付けた・回路を開いた。元に戻すで消えたら波形に戻るのは `effectiveMode` の役目)。
- `ui/graphIv.ts` の `renderIvGraph(svg, input): GraphGeometry`(XY と同じ `GraphInput`。`measureController` が mode `'iv'` のとき呼ぶ):
  - 横 = 電圧 [V]、縦 = 電流 [mA]。軸の名前「電圧 [V]」「電流 [mA]」。目盛りは XY と同じ `niceTicks`。0 の線(`g-zero`)を縦横とも出す。
  - 線は `(measured ?? live).ivCurves` から(測った線と「いまの回路」の線は XY と同じ出し方)。1 本の点は 1000 点まで間引く(`sampleUniform` の考え方)。
  - 2 端子: 線 1 本(`.g-out probe-0`)。
  - トランジスタ: 5 本(`.g-iv.step-0`〜`.step-4`。同じ色相で段の順に濃く。ライト・ダークとも読める色)。各線の右の端(いちばん大きい v の点)の右に札「10 µA」〜「50 µA」(`.g-iv-tag`。枠からはみ出すなら枠の内側の左へ寄せる)。縦軸の下端は 0 にし、0 未満は枠で切る(`graphClip.ts` の考え方)。
  - 線がない(トレーサーの評価がまだ・issues)ときは XY と同じく枠と issues の文だけ。
- 「表示」の時間の [−][＋][◀][▶]・ホイールは I-V では効かない(XY と同じ)。電圧の [−][＋] は縦軸(電流)の拡大に使わない(何もしない)。
- `docs/arch/ui-lab-sound.md` に I-V 表示の段落を足す。

## テスト
- `effectiveMode`: トレーサーがあれば `'iv'` のまま、なければ `'wave'`。
- `renderIvGraph`(`fakeSvgDoc` か jsdom のいまの書き方で): 2 端子の評価で `polyline` が 1 本・札なし。トランジスタの評価で `.g-iv` が 5 本・札が「10 µA」〜「50 µA」の 5 つ・縦の目盛りの最小が 0。
- 自動の切り替え: トレーサーのない盤 → ある盤に変えると mode が `'iv'` になる(切り替えを純粋な関数に分けてテストしてよい)。

## 受け入れ基準
- [x] 上のテストが通る
- [x] プレビューの実験室で、トレーサーに NPN をつなぎ「トランジスタ」にすると、5 本の平らな線と札が出る。ダイオードにつなぎ「2 端子」にすると 0.7 V で折れる線が出る(スクショはスマホ幅で 1 枚まで)
- [x] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- XY の電流計(T294)、回路例(T295)、線の CSV、カーソルで値を読むこと

## 実装メモ
- `modeOnTracerChange`(labView.ts)を `graphModeButton.setTracers(n)` が呼ぶ。数は `measureController.refresh` が `getShown ?? getPresent` の盤から数える。`effectiveMode` の引数は `tracerCount = 1`(省略で I-V を残す)を足した。
- 札は右に入らないとき(10 V 付近の端は常に入らない)は枠の内側の左・線の上に置く。線は `appendDataLayer` の clipPath で切り、縦の下端は 0。
- 試作の確認: 回路の URL(`#lab=`)で NPN・ダイオードを開くと I-V に切り替わり、出力で 5 本+札・0.7 V の折れ線が出た(スマホ幅・ダークで確認。コンソールエラーなし)。偽の DOM は子を覚えないので、テストは `graphIv.test.ts` 内の小さな木を使う。
- 「測定」ボタン(labMeasureButton)は I-V でも押せる(波形の統計が出るだけ。対象外)。

