# アーキテクチャ 8 節 UI: グラフの描画・試し表示・測定・演出と再生(8.5 の前半)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

### 8.5 グラフと「出力」の測定

#### グラフの描画(`graph.ts`)

- `renderGraph(svg, { stage, target, issues, measured, trace, zoom?, legendReserve?, live?, board?, note?, legendLeft?, labView?, onToggleProbe? }): GraphInput → GraphGeometry`。svg の中身を毎回作り直し、`viewBox` を svg の実寸に合わせる。横軸 0〜`durationS`、縦軸は目標・帯・出力と 0 を含む範囲。
  - 目標 = 破線 `.g-target`、許容幅 = 半透明の帯 `.g-band`(waveform の面だけ)、出力 = 実線 `.g-out`。プローブが複数なら `.probe-N` クラスで色・太さを変え、`StageProbe.label` を線の近くに出す。`issues` があれば `.g-issue` に 1 行出す。
  - 出力が「目標・帯・0 を含む範囲」の外へその幅の 2 倍を超えてはみ出す側は、軸を「範囲 ± 幅 × 2」で切り、線を端に張り付けて描き、端に最大(最小)値の札 `.g-clip`(`clipLabel(v, unit)`)を出す(拡大中は切らない)。
  - `GraphInput.note?` は枠の左下に `.g-note`(「。」で 2 行に分ける)。
- **出力の線の元は `measured`(「出力」で測定した `Evaluation`)**。null なら描かない(凡例の「あなたの出力」も出さない)。`trace`: `'solid'` = 実線、`'ghost'` = 前回の測定として薄く(`.g-out.ghost`)、`'reserve'` = 描かず軸の範囲だけ測定結果に合わせる(演出中)。
- 戻り値 `GraphGeometry { n; paths; xAt(t); box; win?; yRange?; yAt?; vAt?; kind?; valueAt? }`(型は `graphGeometry.ts`。graph.ts から re-export): `paths` はプローブごとの出力の点(画面座標 `[x0, y0, x1, y1, …]`。演出が輝点を走らせるのに使う)、`xAt(t)` は時刻 → 画面の x、`box { x0; x1; y0; y1 }` は描画の枠。`valueAt(p, t): GraphReading { value; unit } | null` はプローブ p の出力の線の時刻 t での値(表示の単位。線と同じ点列を `seriesValueAt` で直線補間。右の軸の測定点は右の単位。線を隠した・演出中・キャリアの面は null)。
- 純粋なヘルパ `niceTicks` `bandHalfWidth` `unitOf` `clipLabel`(`graphAxis.ts`)、`switchMarks` `rippleSummary` `rippleParts` も graph.ts から export。
- **直前の出力(T226。T225 の出力の出し隠しを置き換え)**: パズルの面(実験室・単元の測定点つきの凡例でないもの)は `graphPrevious.ts` の純粋な `splitOutputs({ legacy, trace, measured })` で出し分ける。測定中(`'reserve'`)・測った直後(`'solid'`)は「あなたの出力」(実線)= `measured` だけで、直前の出力は出さない。`trace: 'ghost'` のときは実線を出さず、`measured` を「直前の出力」(`.g-prev`。どの測定点も灰色 `--prev`・太さ 3・不透明度 0.55)に出す。重ね順は 直前の出力(格子のすぐ上・判定しない区間の塗りより下)→ 帯・目標 → 出力・試しの線。凡例の「直前の出力」(狭いと「直前」。出すものがなければ項目なし)は `onTogglePrevious` があれば `toggleItem`(`role=button`・`aria-pressed`・隠すと `.off`。`data-probe="0"`)で、押すと直前の出力の線を全プローブまとめて隠す・出す(`hidePrevious`)。縦軸の範囲は出している線だけで決める。`measureController` は `previousHidden`(面を開いている間だけ。保存しない・測定しても保つ)を持つ。実験室・単元の凡例・xy・スペクトル・ボードは対象外(ghost は従来どおり `.g-out.ghost`)。
- **ghost にする条件(`measureController.refresh`)**: 盤が測定した盤面と違う(`status !== 'fresh'`)とき、または試しの線を出している(`liveShown()` = `liveAvailable()`(グラフが開いている・描いている盤 `getShown()` が測定した盤面と違う)かつ「いまの回路」がオン)とき。つまり試しオンで部品・つまみ(「調整」のスライダ)を動かしている途中(盤はまだ測定のまま)も「いまの回路」+「直前の出力」に切り替わり、再生の行も閉じる。試しオフならドラッグ中は実線のまま。
- **判定区間の拡大**: `zoom: 'full' | 'judge'`(省略は full)。judge は ripple の面だけ効き、横軸 `fromS`〜`durationS`・縦軸は `judgeYRange` で絞り(0 は含めない)、目盛りは `niceTicks(lo, hi, JUDGE_TICKS = 7)`。目標は判定区間の点だけ、出力は判定区間を 400 点で取り直す。`legendReserve`(px)は凡例の右端に空ける幅で、入らなければ凡例を短い表記にする。
- `graphGrid.ts` の `appendGrid`(目盛りの格子。graph.ts が使う)、`graphSummary.ts` の `formatRippleSummary`(graph.ts が使う)。
- `graphRange.ts`(純粋): `fitOutputRange(base, values)`(縦軸を切る。`CLIP_SPAN` = 2)・`GraphZoom`・`canZoomJudge(stage)`・`timeWindow(stage, zoom)`・`judgeYRange(…)`・`clipSeries`・`sampleWindow`。
- `screens/zoomToggle.ts`: `createZoomToggle(stage, onChange)`。ripple の面だけ `button.graph-zoom`。状態は play 画面の中だけ。
- **電圧と電流を混ぜた面**: `graphAxes.ts`(純粋)の `unitOf(stage)`・`kindsOf(stage): ProbeKind[]`・`isMixedUnits(kinds)`・`probeAxes(kinds): AxisSide[]`(混ぜたときだけ電流が 'right')・`axisUnit(kinds, side)`(混ぜたときは左 V・右 mA)。引数は面ではなく測定点の種類の並び。
  - `autoRange({ k, targets, halves, bandFrom, base, ripple, outputs }): { lo; hi; ticks; clip }`(「全体」の縦の範囲。目標・帯・0・出力を入れ、`fitOutputRange` で切り、6% の余白、`niceTicks(…, 5)`)・`extendToTicks`。`renderGraph` は軸ごとに `autoRange` を呼び、プローブ p の線・目標・帯・試し・名前・`paths` を自分の軸の y で描く。
  - 右の軸は `graphGrid.ts` の `appendRightAxis`(`.g-axis-r.probe-N`)。混ぜた面だけ右の余白 32 px(`MARGIN_RIGHT_MIXED`)。`yRange`・`yAt`・`vAt` は左の軸。

#### 試し表示・実験室の帯

- **音響モード(`stage.labAudio`。T270)**: 実験室の波形の出力は、線(`.g-out`)の代わりに `graphEnvelope.ts` の `outputBandPolygon(series, p, xs, y)`(`EnvSeries` の max を左→右・min を右→左の多角形。`.g-out-band.probe-N`。不透明度 0.35 + 同色 1 px の縁)で描く。`EnvSeries` でなければ null で線のまま。`valueAt` は null・`GraphGeometry.n` は音の面と同じ数え方。凡例の印は `rect`(`probeLegendItem(p, label, band)`・`standardLegendItems` の `labBand`)。直前・試し・オシロの線と通常モードは線のまま。
- **試し表示**: `renderGraph` の `live?: Evaluation | null`(いまの盤面の評価)があれば、プローブごとに点線 `.g-live` を出力の線の上に重ね、凡例に「いまの回路」(狭ければ「試し」)を足す。縦軸の範囲と切り方は描いた live の値も含める。`issues`・ショート・シミュレーションなしの評価は描かない(凡例の項目も出さない)。`legendLeft?` は凡例の左端(いまは誰も渡さない)。
  - **出し隠しは凡例で**(「試し」ボタンを置き換え): `onToggleLive` があれば凡例の「いまの回路」は `toggleItem`(`data-probe="live"`・`aria-pressed`・隠すと `.off` の取り消し線)。`hideLive` のときは線を描かず縦軸の範囲にも入れないが、項目は残す(押して出し直せる)。単元の凡例(`styleSamples` の「試し」)・実験室の凡例も同じ。`LegendItem.own` / `StyleSample.own`(`OwnToggle { key; hidden; toggle }`)がその項目だけのトグル。**入力の線**: `GraphInput.inputLine`(`graphInput.ts` の `InputLine { band; hidden; toggle }`。`inputBand(stage)` = 入力の包絡線(目標と同じ区間数)の帯)があれば、凡例に項目だけのトグル「入力」(`data-probe="input"`。短い表記も「入力」)を足し、出しているあいだ出力の上に、上と下の 2 本の紫の輪郭線(塗りなし。`.g-input`)で描いて左の縦軸の範囲に入れる。状態は `measureController` の `inputHidden`(初めは隠す。面を開いているあいだだけ。セーブしない)。**目標・許容幅**: `GraphInput.targetView`(`screens/targetToggle.ts` の `TargetView`。パズルの標準の凡例だけ。`createTargetToggle(refresh)` が状態を持つ)があれば、凡例の「目標」(目標の線と包絡線の帯)・「許容幅」(許容幅の帯と ripple の帯・上限線)が項目だけのトグル(key `target`/`band`、隠すと `.off`)になり、隠すと描かないだけで縦軸の範囲は変えない。`play.ts` が「出力」の click(capture)で `show()` して両方を表示に戻す。結果シートのグラフは対象外。xy は凡例がなく `hideLive` に従うだけ(波形の凡例で切り替える)。
  - `measureController` は `liveAvailable()`(グラフが開いている・`measurement` が `getShown()`(盤に出している盤面。調整や移動の途中の仮の盤面を含む)と別の盤面、または未測定)のときだけ `live` を渡し(オフでも渡して `hideLive: true`)、演出中(`reserve`)は渡さない。見出し行・状態の行・誤差・手がかりは出力の結果だけ。
  - `screens/liveState.ts`: `isLiveOn()`・`toggleLiveOn()`。状態はモジュールの変数(既定オン。面を移っても保つ。保存しない)。`measureController` の `toggleLive` が切り替えて描き直す。
- **実験室の帯**: `graphLab.ts` の `envelope(times, values, t0, t1, cols): { min; max; mid }`(列ごとの最小・最大。ステップが入らない列は補間)・`traceSeries(sim, probes, opts)`(実験室は枠の幅 px の列で取り `EnvSeries` = `Series` + `min`・`max`、values は `mid`)・`rangeValues`・`envelopePoints`。実験室の出力・試しの線はこれで描き、縦軸の範囲は min・max の両方を入れ、`GraphGeometry.paths` は `mid`。ふつうの面・箱の面は 200 点のまま。
- **キャリアのある面**(judge が envelope。T219。`graphEnvelope.ts`): 目標は `envelopeBand(Target.envelope[p], durationS)`(区間の中央に並べた上下の包絡線と、縦軸の範囲用の `range`)を `envelopeBandPolygon` で上下の包絡線の間を塗った帯 `.g-target-band`(目標の線の色。凡例の「目標」の見本も帯)。許容幅の帯は描かない。
  - 出力・試しの線は `traceSeries` の `envCols` を判定と同じ `ENVELOPE_BINS`(200)にして、実験室と同じ縦の線の束(列ごとの最小〜最大)で描く(列の値は判定の `envelopeBins` と同じ)。縦軸の範囲は目標の hi・lo と出力の min・max を入れる。判定区間(fromS)の印は今と同じ。
  - `GraphGeometry.paths` は `zigzagPath`(列ごとに (x, 最大) → (x, 最小))で、`n` は列の数 × 2。演出は縦の線の束を左から描く。
  - 重さ(3 万ステップ。プレビューで測定): 置く・戻すたびの試しの線の描き直しまで 35〜50 ms、「出力」の押下 約 10 ms、再生の 1 フレーム 1 ms 未満。表示の間引きはしていない。
- **速い波の面**(`stage.fastWave`。T307): 出力・直前・試し・オシロの線は、キャリアのある面と同じ 200 列の縦の線の束(`graphLab.ts` の `envSeries`。`scopeTraces`・`scopeSeries` は最後の引数 `envCols`)。`GraphGeometry.paths`・`n`・点の読み(出さない)も同じ扱い。
  - 目標の線・許容幅の帯・判定は 200 点のまま(速く刻む目標は折り返してでたらめに見えるので、目標が滑らかな面に使う)。
- 色: `--out`・`--out-2`・`--ok`・`--danger`。実験室の 3 本目以降は 8.14。

#### 測定(`measure.ts`、純粋)

- `Measurement { board; evaluation }`、`measureStatus(m, present)` → `'none' | 'fresh' | 'stale'`(盤面は参照で比べる。元に戻して測定した盤面に戻れば fresh)、`canMeasure(ev)`、`measureOutcome(ev)` → `'pass' | 'fail' | 'short'`(ショートは合格にしない)、`measureHints(stage, m, status, trend)`(不合格の手がかり `{ lines, close, dim, note? }`、それ以外は null)、`sweepProgress`。
- `headParts(stage, m, status, trend)`: 見出し行の項目 `HeadPart { text; ok; short?; trend? }`。
  - 測定前は「▶ 出力 で測定」、stale は先頭に「前回:」、ショートは「ショート」。
  - ripple の面は 平均・リップル の 2 項目、oscillation の面は 周波数・振れ幅 の 2 項目。`short` は目標・上限を省いた表記。
  - 測定点が 2 つ以上の面は測定点ごとの項目: oscillation は「OUT1 2.27 Hz・18.0 V✓」(発振なしは「OUT1 発振なし✗」)、waveform は「OUT1 誤差 1.2%✓」(ok は `perProbe[k] <= tolerance`)。外れた測定点が `.ng` になる。
  - 見出し行の描画は `screens/measureHead.ts` の `renderHead`。項目は 1 行に収める(入りきらなければ `short` → `.graph-error.tight` → 省略記号の順。各項目の `title` に全文)。
- **前の測定との比べ**: `closeness(stage, result)`(waveform・oscillation は `error / tolerance`、ripple は max(`error / tolerance`, `ripple / rippleMaxV`)、ショートは Infinity。1 以下で合格の範囲)、`trendKind(prev, now)`(0.9 倍未満 `better`、1.1 倍超 `worse`、それ以外 `same`)、`measureTrend(stage, prev, now): Trend | null`(今回が不合格で前回があるときだけ)。fresh で不合格のとき最初の項目に `HeadPart.trend`(`.trend.better|worse|same`)を付け、better なら `MeasureHints.note` を最後に出す。`measureController` が `start` で 1 つ前の測定から `trend` を求める(画面の中だけ)。
- **論理の面の真理値表**: `ui/logicTable.ts` の `buildLogicTable(stage, cells | null, dim)`(`.logic-table`)。`createLogicPanel(stage)`(logic の面だけ。グラフの見出し行の下の、たためる「真理値表 ▾」)は `MeasureController` の `onHints(hints, measurement, status)` の第 2・3 引数で更新する。見出し行は「一致 N/M ✓/✗」、結果シートは同じ表と「真理値表 N/M 一致」、星の説明は `starItems(stars, answer, logic)`。
- **論理の面のタイミングチャート(T305。仕様は `docs/spec/3.63-timing-chart.md`)**: 論理の判定のパズルの面(`lab`・`lesson` を除く)だけ、グラフを「タイミング | 波形」で切り替える。
  - `ui/timingModel.ts`(純粋): `timingBands(stage)`(行ごとの `{ t0, t1, atS }`。入力の変わる時刻 = 固定の方形波の切り替わりと固定のスイッチの `timing.flips` の数 + 1 が行数と同じで、各行の `atS` が順に 1 つずつの区間に入れば、その時刻で区切る。そうでなければ観測時間を行数で等分。3.75)、`timingLanes(stage, evaluation | null, extra = [])`(段 `TimingLane { name, kind: 'in' | 'pin' | 'want' | 'out', color: 'in' | 'ch1' | 'ch2' | 'probe-k', series: Series | null, cells: { text: '0' | '1' | '?', tone: 'plain' | 'ok' | 'ng' | 'undecided' }[], want }` の列。入力 → `extra`(オシロのピンの段)→ 出力ごとに目標の段 `want`・出力の段 `out`。`want` の値の列は目標の段だけが持つ)、`voltageLane(base, evaluation, point, stage)`(点の電圧の段。入力もピンもこれで作る)、`splitOverline(name)`、`timingLaneCount`・`timingMinHeight`。入力の電圧は `judge.inputs` と同じ名前の `stage.markers` の点の節点(`pointNodes` → `sim.voltages`)。数字は各行の `atS` に最も近いステップを `logicBit`(決まらないと `?`)。出力は `judge.logic` のマス(合う `ok`・違う `ng`・決まらない `undecided`)。評価がない(出力の前)と、入力は `rows[].in` の段差(5 V / 0 V)と数字、出力の段は線も数字もなし(`cells` は空)。目標の段は評価によらず同じ。線の点は `TIMING_POINTS` = 400(0〜観測時間)。寸法は `TIMING_LAYOUT`(凡例 18・時間軸 18・札 56・段 22〜44・内側 5 px)。
  - `ui/graphTiming.ts`: `renderTimingGraph(svg, GraphInput): GraphGeometry`(`measureController` の `RENDERERS.timing`)。1 つおきの帯・点線の区切り・目標の段(`g.g-tm-want`。点線と数字、札に小さく「目標」`.g-tm-note`。`.g-tm-data` の外に置き、ghost でも薄くしない)・線・数字と下地(`.g-tm-cell.tone-*.kind-*`)・左の札(上線は文字から除いて `.g-tm-over`)・`atS` の三角(`.g-tm-at`)・時間軸・凡例(目標・あなたの出力)。`trace: 'ghost'` は `.g-tm-data.ghost` で薄くし `paths` は空、`'reserve'` は出力の段の線も数字も描かない(`paths` は返す。演出の輝点・再生の丸が出力の段の線の上を動く)。返す `GraphGeometry` は `xAt`(0〜観測時間が枠の左右の端)・`paths`(出力の段ごと)・`box`・`yAt`/`vAt`(最初の出力の段の 0〜5 V)・`valueAt`。CSS は `styles/graphTiming.css`。
  - `screens/timingToggle.ts`: `createTimingToggle(stage, onChange): TimingToggle | null`(`canTiming(stage)` の面だけ。`.graph-view-seg` の 2 つのボタンが `aria-pressed`)。選んだほうはモジュールの変数 `choice`(最初はタイミング。ページを開いている間だけ・面をまたいで残る)。`active()`・`setDisabled()`(演出中)・`key()`・`fit(body)`(タイミングのとき `graph-body` の `min-height` を `timingMinHeight(段の数)` にして、段を 22 px 未満にしない。波形のときは外す)。クリックはグラフ本体に伝えない。
  - つなぎ: `createMeasureController` が `createTimingToggle` を作って `graphBody` に足す(`play.ts` は変えていない)。`drawGraph` は `timing?.active()` なら `RENDERERS.timing`、`legendReserve` は拡大ボタンとの大きいほう、`refresh` の描き直しの鍵に `timing.key()`、`syncButton` で演出中は押せなくする。400 行の上限のため、`measureController.ts` の使っていない import を整理した。
  - **オシロのピンの段(T306)**: `timingModel.ts` の `pinLanes(stage, lines: ScopeLine[] | undefined): TimingLane[]`(CH1 → CH2。隠したチャンネルと節点の取れない点は段にしない。`TimingLane.faded` は `ScopeLine.faded`)を、`renderTimingGraph` が `timingLanes` の `extra` に渡す。ピンの段は `g.g-tm-pin`(`.faded` で薄く)にまとめ、出力の前の `.g-tm-data.ghost` に入れない。演出中(reserve)は数字を出さず、線は `scopePaths` で返して演出が左から描く。`TimingToggle.fit(body, lines)` はピンの段も数えて高さを広げる。`measureController` は `scopeLines` を `fit` の前に作る。
  - 「波形」の凡例は、論理の面では切り替えボタンに届くと折り返す(`graph.ts` の `placeLegend` の `wrap`)。
- **測定点が 3 つ以上の波形の面の段分け(T377。仕様は `docs/spec/3.75-basics-and-ics.md`)**: OUT ごとの段を縦に並べる。縦軸の範囲と時間軸は全段で共有する。
  - `ui/laneModel.ts`(純粋): 対象は `canLanes(stage)` = `judge.type === 'waveform'`・測定点 3 つ以上のパズルの面(`lab`・`lesson`・`custom` を除く)で、電圧と電流を混ぜていない(縦軸を共有するため)。いまは id 129 だけ(テストで固定)。`laneOrder(stage)`(上の段からの測定点の番号。`stage.markers` の y の順。盤で動かしても変えない)、`laneBoxes(n, height, top)`、`laneMinHeight(n)`(1 段 40 px)、寸法は `LANE_LAYOUT`。
  - `ui/graphLanes.ts`: `renderLaneGraph(svg, GraphInput): GraphGeometry`。線の取り方・出し分け(`splitOutputs`)・重ね順・凡例の項目・電圧の拡大(`leftRange`)は `renderGraph` と同じ部品を使う。オシロ・入力の線は全段に薄く(`.g-lane-shared`、演出中は `.g-scope.in-lane`)。`paths`・`valueAt` は測定点の順、`scopePaths` は段 × チャンネル、`yAt`・`vAt` は一番上の段(水平カーソルは一番上の段だけに出る)、`box` は全段。
  - `GraphGeometry.readouts?`(測定点の順の `{ x, y }`)があると、`graphCursor` が時刻の線の値を段の名前の下に書く(`.g-lane-read.probe-N`)。低い段(34 px 未満)では省き、縦軸の数字は 26 px 未満で省く。
  - つなぎ: 種類 → 描く関数の表 `RENDERERS` は `ui/graphRenderers.ts`(`measureController` から移した)。`wave` は `renderWaveGraph` が `canLanes` で `renderLaneGraph` か `renderGraph` を選ぶ。`createMeasureController` が `graph-body` に `.lane-body` と `min-height` を付け、狭い画面の帯では `compact.css` が高さを外し、手がかりの行を帯の下(トレイの上端)に置く。結果シート・解説の図は対象外。
- **ブラックボックスの面**: `measuresOnly(stage)` の面は、グラフに目標・帯を描かず、見出し行は `labHeadParts`、手がかり・前回との比べは出さない。judge が合格にしないので演出・結果シートも出ない。盤の流れ(`flowSource` が box- の配線の区間を除く)・電位の色(`potentialController` が `withoutBlackBox` の盤面を渡す)・電流の札は箱の中を出さない。
- **焼けた部品**: `measureOutcome` は `evaluation.burned` が空でなければ(ふつうの面で)合格にしない。`measureHints` は手がかりの先頭に `burnText` を置き「おしい!」を出さない。見出し行の誤差の ✓ も付けない。
  - 見せ方は `ui/board/burnMarks.ts` の `createBurnMarks(svg)`(`set(burned, hot)`・`setTime(t)`・`reattach()`・`clear()`)と純粋な `marksAt(burned, hot, t)`: 盤の時刻 t に `atS ≤ t` の部品の `g.part` と電位の層の `.pot-body[data-part]` に `.burned`(`burn.css`)、`Evaluation.hot` の部品に `.hot` を付ける。シークバーで戻すと外れる。
  - LED の光は `ledGlows` が `burned` の `atS` と時刻で除く(漏れ電流 `LED_MIN_AMPS` = 1 µA 未満も光らせない)。`measureController` は測定のとき `set`+`setTime`、`onTime`・`onClose` で `setTime`、盤が測定から変わったらすぐ `clear`。実験室でも出る。試しの線では出さない。
- **火花**: 盤に「火花が飛びそうです」が出る回路で「出力」すると、再生が火花の時刻を通ったときに、部品のすき間で火花がとぶ(ショートのときは警告と同じく出さない)。場所と時刻は `board/sparks.ts` の `sparkGaps(board, sim, pointNodes)`(盤は固定部品込み): 節点が `SPARK_VOLTS` を超え始めたステップごとに 1 か所。最大の節点電圧の半分以上がかかるすき間から、開いた接点 → 半導体 → そのほか → コイルの順に選ぶ。箱の中は選ばない。
  - 見せ方は `ui/board/sparkLayer.ts`(`spark.css`)。時刻が前へ進んで通ったときだけ 1 回とぶ(巻き戻し・✕ ではとばない)。reduced-motion では火花の時刻から後ろの間、稲妻を置くだけ。
  - `measureController` は、焼けた・熱い印と火花を `ui/board/eventMarks.ts` の `createEventMarks(stage, svg)`(`set(board, ev)`・`setTime(t, quiet?)`・`reattach()`・`clear()`)でまとめて扱う。

#### 演出と再生

- **再生位置の線(T270)**: `MeasureController.seekPlayback(t)`(`playback.seekTo`。paused になる)。実験室の「▶ 発音」は鳴っている間 requestAnimationFrame で `voiceTime(position, durationS, repeats)`(`labVoice.ts`)の時刻に置く。置いたあとの `playback()` の段階・時刻が次のフレームで違えば、ほかの操作が先とみなして音を止める。終わる・止めると右端(durationS)に置く。reduced-motion は動かさず右端のまま。
- `scope.ts`: `createScope(svg, geometry): Scope { draw(f); clear() }`。層 `.g-scope` に、`draw(f)`(f = 0〜1)まで輝点(`.g-spot` + `.g-spot-halo`)と通ったところの出力の線(`.g-out`)を描く。直近 `HOT_FRACTION` = 15% は太く明るい線(`.g-out-hot`)。`geometry.scopePaths`(オシロ)は光らせず、描き終えたグラフと同じ class の線と小さな点 `.g-scope-spot.ch-N` だけ。純粋なヘルパ `sliceSweep` `spotAt`。
- `playback.ts`(純粋): `PLAY_SPEEDS = [0.5, 1, 2]`(既定 `DEFAULT_PLAY_SPEED` = 1)、`PLAY_MIN_S` = 2、`playLengthS(durationS, speed)` = max(durationS, 2) / speed、`advance(t, dtMs, durationS, speed)`、`stepSize(durationS, big?)` = durationS / 200(big は / 20)、`seekClamp`、`nextSpeed`、`speedLabel`、`formatPlayTime(t, durationS)`、`xToTime(x, xAt, durationS)`。段階 `PlayPhase = 'first' | 'playing' | 'paused' | 'ended'`、知らせ `PlaybackView { phase; t }`。
- `playbackKeys.ts`(純粋)の `playbackKeyAction(e)`(Space・←/→・Home/End・Esc)。`screens/graphScrub.ts` の `attachGraphScrub({ body, svg, canScrub, timeAtX, seekTo })`(1 回目の再生のあと、グラフをなぞると `paused` でその時刻へ)。
- `playbackClock.ts`: `createPlaybackClock({ durationS, onTime(t), onEnd() }): { play(); pause(); toggle(); seek(t); setSpeed(s); time(); playing(); destroy() }`。requestAnimationFrame で `advance` を回し(1 フレーム最大 100 ms)、最後に着いたら止めて `onEnd`。`seek` は `onTime` だけ呼ぶ。`play` は最後にいれば 0 から。
- 型 `PlaySpeed`(`playback.ts`、playbackController が使う)。`PlaybackController` は `playbackController.ts` の戻り値の型(`MeasureController` が持つ)。
- `screens/playbackController.ts`: `createPlaybackController({ durationS, graphSvg, corner?, tools?, tester?, reduced, onTime(view), onFirstEnd(), onClose() }): { begin(geometry | null); skipFirst(); inFirst(); view(); redrawn(geometry); timeAtX(x); seekTo(t); key(k); deactivate(); destroy() }`。
- `graphCursor.ts`: `createGraphCursor(svg): { show(geometry, t, durationS, lab?); hide() }`。時刻の線 `.g-cursor`・上端の時刻の札・プローブごとの点 `.g-cursor-dot`。点ごとに透明の当たり `.g-cursor-hit`(半径 9)を重ね、マウス(`pointerType === 'mouse'`)を合わせている間だけ、点の右上(右端なら左・上端の札にかかるなら下)に札 `.g-cursor-tip`(「0.46 s・3.70 V」。時刻は `formatPlayTime`、値は `formatReading`(V は `formatCursorVolts`))を出す。枠の色はプローブの色。タッチでは出さない。再生中は点に付いて動く。純粋なヘルパ `pathYAt`・`formatReading`・`tipPlace`。
  - `begin(geometry)` は `first` で 0 から再生し、時計の時刻で `scope.draw(t / durationS)`(null なら `ended` = 最後の時刻から)。first が最後に着く・`skipFirst` で `ended` にして `onFirstEnd`。以後、時刻の線を `redrawn` と時刻のたびに動かす。
  - ⏯: `ended` → 0 から `playing`、`playing` → `paused`、`paused` → `playing`。シークバーは `paused` にしてその時刻へ。✕ は `deactivate` して `onClose`。`view()` は再生の行を出している間だけ `{ phase, t }`(閉じたら null)。速さは画面の中だけ保つ。
- `screens/transport.ts`: `createTransport({ durationS, reduced, onToggle, onSeek, onSpeed, onClose }): { el; sync(t, phase); setSpeed(s); adoptTester(button) }`。`div.board-tools.transport` に ⏯ `.transport-toggle`(reduced では出さない)・シークバー `input[type=range].transport-seek`・速さ `.transport-speed`・テスター(道具の行から移す)・✕ `.transport-close`。出している間は `.board-corner.playback` で道具の行を `hidden` にする。行の幅が `TRANSPORT_ROOMY_PX`(480)以上のときだけ ⏮ `.transport-start` と時刻の文字 `.transport-time` を出す。

#### スペクトルの区間・measureController・電位の色と電流の札・8.5b 電流の流れの表示

`docs/arch/ui-graph-measure.md` に分けた。
