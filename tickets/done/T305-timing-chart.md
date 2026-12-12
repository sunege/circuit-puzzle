# T305: 論理の面のタイミングチャート

## 目的
論理の判定の面のグラフに「タイミング | 波形」の切り替えを置き、入力と出力を段に並べたタイミングチャートに 0・1 の論理値を出す。仕様は `docs/spec/3.63-timing-chart.md` の「対象」「切り替え」「タイミングチャートの形」。オシロのピンの段は T306(この チケットでは段の並びにピンの場所を空けておくだけ)。

## 読むもの
- `docs/spec/3.63-timing-chart.md`(上の 3 節)
- `docs/arch/ui-graph.md` の「グラフの描画」「論理の面の真理値表」「演出と再生」「measureController」の段落
- `src/ui/screens/measureController.ts`(`RENDERERS` と `drawGraph`。399 行)・`src/ui/screens/measureTypes.ts`・`src/ui/screens/zoomToggle.ts`(凡例の行の右に置くボタンの手本)・`src/ui/screens/play.ts`(400 行。`createZoomToggle` と `createLogicPanel` の所だけ)
- `src/ui/graphGeometry.ts`(`GraphGeometry`)・`src/ui/logicTable.ts`・`src/judge/judge.ts` の `logicBit`・`LogicCell`・`logicVoltages`
- 節点の電圧の取り方の手本: `src/ui/scopeModel.ts` の `scopeSeries`(`pointNodes` → `sim.voltages`)

## 作るもの
- **純粋な段の模型** `src/ui/timingModel.ts`(DOM に触れない):
  - `timingBands(stage)`: 行ごとの区間 `{ t0, t1, atS }`(観測時間を行の数で等分)
  - `timingLanes(stage, evaluation | null, extra?)`: 段の列 `{ name, kind: 'in' | 'pin' | 'out', color の目印, series | null, cells }`。入力は `judge.inputs` の名前と同じ札の印(`stage.markers`)の点の節点の電圧、出力は `stage.probes` の電圧。`cells` は行ごとの `{ text: '0' | '1' | '?', tone: 'plain' | 'ok' | 'ng' | 'undecided' | 'expect' }`(入力は `logicBit`、出力は `judge.logic` のマス)。評価がない(出力の前)ときは、入力は `rows[].in` から、出力は期待の数字(tone `expect`)。`extra` は T306 のピンの段を入れる口(このチケットでは空でよい)
  - 上線の合成文字(U+0304)を分ける小さな関数(`splitOverline('S̄') → { base: 'S', overline: true }`)
- **描画** `src/ui/graphTiming.ts` の `renderTimingGraph(svg, input: GraphInput): GraphGeometry`(仕様の寸法どおり。帯・点線の区切り・`atS` の三角・左の札・線・期待の点線・数字と下地・凡例・時間軸)。`trace === 'ghost'` は線と数字を薄く、`'reserve'` は出力の線を描かない(演出が描く)。返す `GraphGeometry` は `xAt`(時刻の線・なぞる操作)・`paths`(出力の段の線の画面座標。演出の輝点と再生の丸がその上を動く)・`box`・`yAt`/`vAt`(最初の出力の段の 0〜5 V)を持つ。CSS は `styles/graphTiming.css`
- **切り替え** `src/ui/screens/timingToggle.ts`: `.graph-view-seg`(「タイミング」「波形」の 2 つのボタン、`aria-pressed`)。論理の判定のパズルの面(`lab`・`lesson` を除く)だけ作り、ほかは null。選んだほうはモジュールの変数で覚える(最初はタイミング)。押したら描き直す。クリックはグラフ本体に伝えない。演出中は押せない
- **つなぐ**: `measureController` の `RENDERERS` に timing を足し、論理の面でタイミングを選んでいるときに `renderTimingGraph` で描く。凡例の行の右にボタンの幅を空ける(`legendReserve`)。グラフの領域の高さが足りないときに広げる(段 22 px 未満にしない)
- `measureController.ts` と `play.ts` は 400 行の上限にいるので、足す前に小さな部分を別ファイルへ出す(どこを出したかを実装メモに書く)
- `docs/arch/ui-graph.md` に段落を足す(模型・描画・切り替え・つなぎ方)

## テスト
- `timingBands`: すべての論理の判定の面(`src/stages` の全面から judge.type が logic のもの)で、各行の `atS` が自分の区間 `[t0, t1]` に入る。面 69 の区間は 0〜0.5・0.5〜1・…
- すべての論理の判定のパズルの面で、`judge.inputs` の名前ごとに同じ札の印がある
- `timingLanes`: 面 68 の想定解を `evaluateBoard` した評価で、段は A・B・OUT の順、OUT の数字は 0・1・1・0 で全部 `ok`、A は 1・1・0・0。想定解の NAND を 1 つ外した盤では OUT に `ng` か `undecided` が出る。評価なしでは入力が `rows[].in`、出力が期待の数字(`expect`)
- 面 71(入力 3・出力 2)の段の数が 5、面 69 の段の名前の上線が `splitOverline` で分かれる
- `renderTimingGraph` を `fakeSvgDoc.ts` か jsdom で描き、段の数・数字の数(段 × 行)・`atS` の三角の数・`xAt(0)`・`xAt(durationS)` が枠の左右の端になることを確かめる

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューのスマホ幅(375 px)で、画面のステージ 68(id 71)を想定解で出力すると、A・B・C・S・Cout の 5 段と 0・1 の数字が仕様どおりに出る。「波形」を押すと今のグラフに戻り、別の論理の面へ行っても選んだほうが残る。出力の前は期待だけが薄く出る。再生とグラフをなぞる操作で時刻の線が動く。スクショは 1 枚まで
- [ ] 論理でない面(例: 画面のステージ 62 = id 65)にボタンが出ない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- オシロのピンの段(T306)
- 結果シートの「波形を見る」・単元の面・実験室のタイミング表示
- 判定・星・真理値表のパネルの変更

## 実装メモ
- 切り替えのボタンは `measureController` が作って `graphBody` に足す(`play.ts` は触っていない)。400 行の上限は、`measureController.ts` の使っていない import 6 行を消して空けた(ちょうど 400 行)。
- `timingLanes` の `extra` は `TimingLane[]`(T306 は `voltageLane(base, evaluation, point, stage)` でピンの段を作って渡す。ピンの段の数は `timingToggle.fit` の `timingLaneCount(stage)` にも足すこと)。段に `want`(出力の期待)を足してある。
- 出力の前は評価がない(`measured` が null)ので、入力は `rows[].in` の段差。演出中(`reserve`)は出力の数字を期待のままにして結果を先に見せない。波形のグラフ・オシロには触れていない。
- 375 px で面 71 を想定解で出力: 5 段・数字 40 個、「波形」で戻り別の論理の面でも残る、id 65 にボタンなし、なぞると時刻の線と点が出力の段の線の上を動くのを確かめた。時刻の線の上端の札は右端で「波形」ボタンと少し重なる(見た目だけ)。
