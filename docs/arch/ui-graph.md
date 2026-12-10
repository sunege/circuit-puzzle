# アーキテクチャ 8 節 UI: グラフ・測定・結果・テスター・上限(8.5・8.5b・8.6・8.8・8.10・8.10b・8.11)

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
- **ブラックボックスの面**: `measuresOnly(stage)` の面は、グラフに目標・帯を描かず、見出し行は `labHeadParts`、手がかり・前回との比べは出さない。judge が合格にしないので演出・結果シートも出ない。盤の流れ(`flowSource` が box- の配線の区間を除く)・電位の色(`potentialController` が `withoutBlackBox` の盤面を渡す)・電流の札は箱の中を出さない。
- **焼けた部品**: `measureOutcome` は `evaluation.burned` が空でなければ(ふつうの面で)合格にしない。`measureHints` は手がかりの先頭に `burnText` を置き「おしい!」を出さない。見出し行の誤差の ✓ も付けない。
  - 見せ方は `ui/board/burnMarks.ts` の `createBurnMarks(svg)`(`set(burned, hot)`・`setTime(t)`・`reattach()`・`clear()`)と純粋な `marksAt(burned, hot, t)`: 盤の時刻 t に `atS ≤ t` の部品の `g.part` と電位の層の `.pot-body[data-part]` に `.burned`(`burn.css`)、`Evaluation.hot` の部品に `.hot` を付ける。シークバーで戻すと外れる。
  - LED の光は `ledGlows` が `burned` の `atS` と時刻で除く(漏れ電流 `LED_MIN_AMPS` = 1 µA 未満も光らせない)。`measureController` は測定のとき `set`+`setTime`、`onTime`・`onClose` で `setTime`、盤が測定から変わったらすぐ `clear`。実験室でも出る。試しの線では出さない。

#### 演出と再生

- **再生位置の線(T270)**: `MeasureController.seekPlayback(t)`(`playback.seekTo`。paused になる)。実験室の「▶ 発音」は鳴っている間 requestAnimationFrame で `voiceTime(position, durationS, repeats)`(`labVoice.ts`)の時刻に置く。置いたあとの `playback()` の段階・時刻が次のフレームで違えば、ほかの操作が先とみなして音を止める。終わる・止めると右端(durationS)に置く。reduced-motion は動かさず右端のまま。
- `scope.ts`: `createScope(svg, geometry): Scope { draw(f); clear() }`。層 `.g-scope` に、`draw(f)`(f = 0〜1)まで輝点(`.g-spot` + `.g-spot-halo`)と通ったところの出力の線(`.g-out`)を描く。直近 `HOT_FRACTION` = 15% は太く明るい線(`.g-out-hot`)。純粋なヘルパ `sliceSweep` `spotAt`。
- `playback.ts`(純粋): `PLAY_SPEEDS = [0.5, 1, 2]`(既定 `DEFAULT_PLAY_SPEED` = 1)、`PLAY_MIN_S` = 2、`playLengthS(durationS, speed)` = max(durationS, 2) / speed、`advance(t, dtMs, durationS, speed)`、`stepSize(durationS, big?)` = durationS / 200(big は / 20)、`seekClamp`、`nextSpeed`、`speedLabel`、`formatPlayTime(t, durationS)`、`xToTime(x, xAt, durationS)`。段階 `PlayPhase = 'first' | 'playing' | 'paused' | 'ended'`、知らせ `PlaybackView { phase; t }`。
- `playbackKeys.ts`(純粋)の `playbackKeyAction(e)`(Space・←/→・Home/End・Esc)。`screens/graphScrub.ts` の `attachGraphScrub({ body, svg, canScrub, timeAtX, seekTo })`(1 回目の再生のあと、グラフをなぞると `paused` でその時刻へ)。
- `playbackClock.ts`: `createPlaybackClock({ durationS, onTime(t), onEnd() }): { play(); pause(); toggle(); seek(t); setSpeed(s); time(); playing(); destroy() }`。requestAnimationFrame で `advance` を回し(1 フレーム最大 100 ms)、最後に着いたら止めて `onEnd`。`seek` は `onTime` だけ呼ぶ。`play` は最後にいれば 0 から。
- 型 `PlaySpeed`(`playback.ts`、playbackController が使う)。`PlaybackController` は `playbackController.ts` の戻り値の型(`MeasureController` が持つ)。
- `screens/playbackController.ts`: `createPlaybackController({ durationS, graphSvg, corner?, tools?, tester?, reduced, onTime(view), onFirstEnd(), onClose() }): { begin(geometry | null); skipFirst(); inFirst(); view(); redrawn(geometry); timeAtX(x); seekTo(t); key(k); deactivate(); destroy() }`。
- `graphCursor.ts`: `createGraphCursor(svg): { show(geometry, t, durationS, lab?); hide() }`。時刻の線 `.g-cursor`・上端の時刻の札・プローブごとの点 `.g-cursor-dot`。点ごとに透明の当たり `.g-cursor-hit`(半径 9)を重ね、マウス(`pointerType === 'mouse'`)を合わせている間だけ、点の右上(右端なら左・上端の札にかかるなら下)に札 `.g-cursor-tip`(「0.46 s・3.70 V」。時刻は `formatPlayTime`、値は `formatReading`(V は `formatCursorVolts`))を出す。枠の色はプローブの色。タッチでは出さない。再生中は点に付いて動く。純粋なヘルパ `pathYAt`・`formatReading`・`tipPlace`。
  - `begin(geometry)` は `first` で 0 から再生し、時計の時刻で `scope.draw(t / durationS)`(null なら `ended` = 最後の時刻から)。first が最後に着く・`skipFirst` で `ended` にして `onFirstEnd`。以後、時刻の線を `redrawn` と時刻のたびに動かす。
  - ⏯: `ended` → 0 から `playing`、`playing` → `paused`、`paused` → `playing`。シークバーは `paused` にしてその時刻へ。✕ は `deactivate` して `onClose`。`view()` は再生の行を出している間だけ `{ phase, t }`(閉じたら null)。速さは画面の中だけ保つ。
- `screens/transport.ts`: `createTransport({ durationS, reduced, onToggle, onSeek, onSpeed, onClose }): { el; sync(t, phase); setSpeed(s); adoptTester(button) }`。`div.board-tools.transport` に ⏯ `.transport-toggle`(reduced では出さない)・シークバー `input[type=range].transport-seek`・速さ `.transport-speed`・テスター(道具の行から移す)・✕ `.transport-close`。出している間は `.board-corner.playback` で道具の行を `hidden` にする。行の幅が `TRANSPORT_ROOMY_PX`(480)以上のときだけ ⏮ `.transport-start` と時刻の文字 `.transport-time` を出す。

#### スペクトルの区間と時刻での描き直し(T278)

- `GraphInput.timeS?`(再生の時刻。再生がなければ観測時間の右端)を `renderSpectrumGraph` が `spectrumWindow(labView, durationS, timeS)`(`labView.ts`)に渡して区間を決める。枠の右上に区間を `.g-spec-span`(`.g-note`)で出す(「t = 300 ms のまわり 50 ms」「0〜600 ms の全体」。`spectrumSpanLabel`)。
- `screens/spectrumFollow.ts` の `createSpectrumFollow({ active, redraw, schedule? }): { request(t); cancel() }` は、時刻が変わるたびの `request` を 1 フレーム 1 回(requestAnimationFrame)にまとめて `redraw` する。`measureController` が、`playback` の `onTime`(1 回目の掃引・▶ 発音・シークバー・キー)と `onClose` から `request` する。`active` は「スペクトル・`fftSpan` が null でない・測定が今の盤面と合っている(fresh)・試しの線なし」のときだけ。区間が全体なら時刻では描き直さない。
- スペクトルのグラフの上のドラッグ・タップは周波数の読み(`graphSpectrum.ts` の `hit`)で、再生の時刻は動かさない(`timeAtX` は波形以外で null)。

#### measureController

- `screens/measureController.ts`: `createMeasureController({ stage, runButton, infoEl, onHints, graphSvg, graphBody, boardSvg, lockEls, getPresent, evaluate, ensureGraphOpen, onPass, getZoom, zoomButton?, liveButton?, getLive?, getLiveInset?, getShown?, onSwitchTime?, onPlayback?, corner?, tools?, tester?, labView?, onToggleProbe?, onMoveCursor?, onChange? }): MeasureController { start(animate?); skip(); busy(); hasRun(); measuredBoard(); last(); geometry(); refresh(ev?); stopFlow(); playback(); playbackKey(k); boardTime(board); reattach(); destroy() }`。
  - `playback()` が `PlaybackView | null`、`onPlayback(view | null)` が段階と時刻の変化を知らせる。`boardTime(b)` は盤を描き直すときのスイッチの時刻(再生中は再生の時刻、測定した盤面なら最後、違えば 0)、`reattach()` は盤を描き直したあとに流れの層を付け直す。見せ方は `getZoom()` で毎回読む(変わったら `refresh()`)。
  - 「▶ 出力」ボタン(`.graph-run`、見出し行の左。グラフを畳んでいても見える)。検証エラーがあるか評価が来る前は押せない。押すと確定した盤面(`history.present`)を測定する。測定後に盤が変わる(stale)と、ボタンに `.run-dot` を付け、前回の線を薄く残し、見出し行を「前回: …」にする。
  - **演出**(1 回目の再生 `first`。×1 で max(観測時間, 2 秒)): グラフを開き、`lockEls`(ヘッダー・盤・トレイ)を `inert` にして編集を止め、盤の svg に `.powered` を付けて掃引する。同時に電流の流れを見せる(`start` で `flowSource` を作って `flowLayer` に渡す。時刻が変わるたびに `flow.setTime(t)`・`onSwitchTime(t)`・`onPlayback(view)`。一時停止の間も流れは止めない)。
  - 「出力」の直後から、測定した盤面と今の盤面が同じ(`'fresh'`)の間は、道具の行の代わりに再生の行を出す。fresh でなくなると再生を止めて道具の行に戻し、流れも止める(元に戻して fresh に戻っても、再生の行は次の「出力」まで出さない)。✕ で閉じたあとは最後の時刻の流れを流し続ける。`stopFlow()` は道具の行のテスターをオンにしたとき play.ts が呼ぶ。`flowLayer` は `renderBoard` が svg を作り直すと外れるので、play.ts の `draw` が `reattach()` を呼ぶ。
  - グラフをタップすると 1 回目を飛ばして結果へ進む。`prefers-reduced-motion` では演出なしで線を描いてすぐ結果へ(再生の行は ⏯ なしで出す)。
  - **合格**: 掃引のあと帯を `GLOW_MS`(0.6 秒)緑に光らせ(`.graph-svg.glow`)、中央に「一致!」のスタンプ(`.g-stamp`、`role=status`)を出し、掃引の終わりから `PASS_HOLD_MS` = 1200 ms 待って `onPass` を呼ぶ。待つ間にグラフをタップするとすぐ進む。reduced-motion は掃引なし・`PASS_HOLD_REDUCED_MS` = 600 ms で進む(不合格はすぐ)。`start(false)`(開発用)はスタンプなし。待つ間も `busy()` は true。不合格の手がかりは `onHints` で渡し、play が状態の行に出す。close なら誤差を `--accent` 色(`.near`)にする。ショートは手がかりなし。
- `screens/graphStatus.ts`: `createGraphStatus({ row, overlayHost, area }): GraphStatus { setHints(hints | null); setTester(on, diff | null); setScope(on); destroy() }`。状態の行 `.graph-status`(高さ 22 px 固定)の中身を 手がかり > オシロの案内(8.10b)> テスターの「2 点の差」/ 案内文(`.tester`)> 空 の優先順で決める。手がかりは 1 行目だけを出し(close なら先頭に「おしい!」`.hint-close`、2 行以上なら末尾に「…」)、行(`role=button`)のタップ・Enter で全文 `.graph-status-full` をグラフ本体の上に重ねる。もう一度タップ・グラフの外の pointerdown で閉じる。
- `play.ts`: 評価は検証エラー・ショートの警告・試しの線・LED の光のために回す。評価が変わる・確定した盤面が変わる・グラフの大きさが変わるたびに `measure.refresh()`。ショート警告(`.short-warning`、`judge.short` で表示)は今の盤面の評価に従う。
- `screens/evalScheduler.ts`: `createEvalScheduler({ stage, isPreview, onEvaluated, quiet?, … }): { schedule(board); evaluateNow(board); peek(board); last(); hold(on); destroy() }`。1 フレーム 1 回にまとめ、同じ参照は再評価しない。`hold(true)` の間(T289。鍵盤のパネルのつまみをつかんでいる間)は `schedule` が最新の盤面を覚えるだけで評価せず、`hold(false)` で覚えた盤面があれば次のフレームに 1 回評価する(`evaluateNow`・`peek` は休んでいても評価する)。仮の盤面は重いとき間引く(`SLOW_EVAL_MS`・`THROTTLE_MS`)。

#### 電位の色・電流の札

- `ui/board/potentialLayer.ts`: `createPotentialLayer(svg): PotentialLayer { show(board, evaluation, netlist, range); setTime(t); reattach(); stop(); destroy() }`。`board` は固定部品込み。
  - 配線の層 `.pot-wires`(`line.pot-wire` と接続した端点の丸)と、端子・接続点・マーカーの点の丸と 2 端子の部品の本体(`g.part` の記号を写した `.pot-body`。端子 a → b の `linearGradient` を当てる。抵抗・インダクタ・ダイオードなどはなめらか、コンデンサ・電池・信号源・スイッチは 50% で切り替え)の層 `.pot-top`(svg の末尾)。どちらも `pointer-events: none`。
  - 色は `potentialColor(f)` = `color-mix(in oklch, var(--pot-high) f%, var(--pot-low))`、不定は `POTENTIAL_NONE` = `var(--pot-none)`(`base.css`)。スイッチは演出中に記号が描き直されるので `setTime` が写し直す。
- `screens/potentialController.ts`: `createPotentialController(stage, boardSvg)` が電位の層・凡例・電流の札をまとめ、`begin(m, source)`・`setView(view)`・`reattach()`・`stop()`・`destroy()` で measureController につなぐ。`reattach()` は電流の層より先に付け直す。`issues`・ショートのときは何も出さない。
- `ui/format.ts` の `formatCurrent(amps)`(有効数字 3 桁。「< 1 µA」)。`ui/board/currentLabels.ts` の `createCurrentLabels(svg, bounds): CurrentLabels { show(source, board, markers); setView(view); reattach(); stop(); destroy() }`。
  - `setView` は `paused` の間だけ、時刻 t の `wireFlows` から `currentPaths` を作り、|amps| ≥ `minFlow(iMax)` の道ごとに、最も長い区間の中ほどに「向きの矢印 + 数値」の札(`.cur-layer` > `.cur-label`)を出す。ほかの段階・閉じたときは消す。同じステップなら作り直さない。
  - 置き場所は `labels.ts` の `placeCalloutScored`(値の文字・鍵の印・他の札・盤の枠を避ける。`free` も返す)で、数値の大きい順。道ごとに長い区間から最大 3 本まで探し、どこも重なるなら札を出さない。

- **電圧の拡大・カーソル(T256)**: `renderGraph` の電圧の拡大(`labView.volt`)は実験室と、`puzzleView.ts` の `canViewPuzzle` の面(実験室・単元・ブラックボックス・論理・キャリア・**左の軸が電圧でない(電流だけの)面**を除く waveform/ripple/oscillation)で効く(判定区間の拡大中は効かない)。縦軸の範囲は `graphLeftRange.ts` の `leftRange({ judge, view, shown, k, clipMarks, auto })`(判定区間の拡大 > 電圧の拡大 > 自動)。拡大中は軸を切らず、`.g-clip` の札はパズルでは出さない(実験室は出す)。線は枠に張り付く。水平カーソルは measureController が実験室とパズルの面で `createGraphHCursor` を使う。見出し行のボタンは `screens/puzzleHeadButtons.ts`(arch/ui-lab-learn.md)。
- **データの線は枠で clip する**: `graphClip.ts` の `appendDataLayer(svg, box)` が枠の `clipPath`(id は呼ぶたびに連番)付きの `<g class="g-data">` を返し、直前の出力・帯・目標・出力・オシロ・入力・試しの線はその中に描く。軸・目盛り・凡例・札・カーソルは clip しない。
- graph.ts から分けた小さな部品: `graphClipMarks.ts`(`appendClipMarks`)・`graphPaths.ts`(`tracePaths`)。measureController から分けたもの: `screens/measureViewKey.ts`(`labViewKey`・`labGraphNote`・`keepLegendFocus`・`switchMarkKey`・`reducedMotion`)。

### 8.5b 電流の流れの表示

- `ui/board/flowModel.ts`(純粋): `flowSource(stage, board, evaluation): FlowSource | null`。`FlowSource { segments; iMax; at(t); wiresAt(t) }`: 固定部品込みの盤面と `stageMarkers` で、`at(t)` は `sampleIndex(sim, t)` のステップの `wireFlows` をその場で求め、同じステップは使い回す。`iMax` は `terminalCurrentMax`(全ステップから最大 `FLOW_SCALE_SAMPLES` = 2000 個を等間隔に見る)。
- `ui/board/flowLayer.ts`: `createFlowLayer(svg): FlowLayer { show(source); setTime(t); reattach(); stop(); destroy() }`。一時停止の間も `setTime` の時刻の電流で動く。
- `ui/board/currentLabels.ts` の `labelPaths` は `learnCircuit.ts`(学ぶの回路の図)も使う。
  - 区間ごとに `line.flow-seg`(破線、色 `--flow`、止まっている区間は `.idle`)を、最初の `.part` の前(配線の上・部品の下)の層 `.flow-layer` に置き、requestAnimationFrame で `stroke-dashoffset` を動かす。
  - `prefers-reduced-motion` では動かさず、流れている区間の中ほどに `polygon.flow-arrow` を置く(向きは `setTime` で更新)。
- **端子の線の流れ**: `src/board/partLeads.ts`(純粋)の `PART_LEADS`(種類・端子名ごとの、端子の点 → 本体の入口の折れ線。rot 0 の局所 px)と `partLeadFlows(part, sim, n): SegmentFlow[]`(`wireId` は `lead:<部品 id>:<端子名>`、`amps` は端子 → 本体が正。座標はマス単位)。
  - `flowSource` の `segments`・`at(t)` は配線の区間の後ろにこれを足す(箱の中の部品は除く)。`FlowSource.wiresAt(t)` は `lead:` を除いたもの(`isLeadFlow`)で、電流の札(`currentLabels`・`learnCircuit`)はこちらを使う。
  - `createFlowLayer` は端子の線を別の `g.flow-layer.flow-leads` にして、部品の記号と電位の層(`.pot-top`)の上に入れる。端子の線に矢印(reduced-motion)は出さない。

### 8.6 値の変更とクリア

- **交換**: 置いた部品の値は、ツールバーの「⇄ 交換」(値のある部品と、種類を選べるまとまりの部品。いつも押せる)で開くポップアップ `board/swapPopover.ts` の `openSwapPopover(opts): Popover`(`.popover.swap-popover`)で替える。値のない部品には出さない(まとまりの部品を除く)。
  - **2 つのタブ**(値のある種類。単元の面と、`allowedValues` で値が決まっている種類(実験室を除く)はタブなしで `lessonSwapKeys` のチップ 1 段): 上の `.swap-tabs` の「★ お気に入り」「すべて」(`aria-pressed`)。最後に選んだタブを `ui/lastUsed.ts` の `lastSwapTab()` / `setLastSwapTab()`(アプリを開いている間だけ。初めは ★)で覚え、★ のタブに使える ★ がなければ「すべて」で開く。
  - **★ お気に入り**: `board/swapOwned.ts` の `createSwapOwned(opts): HTMLElement`(`.swap-owned`)。並びは `swapModel.ts` の `favoriteSwapKeys(save, stage, board, part)` = 今の値と、その種類の ★ のうち交換できる値(値の順)。持つ値のある桁が 2 つ以上なら桁のタブ(`ownedDecadeGroups`)。★ が 1 つもなければ `note`「★ はまだありません。「★ を編集」で付けられます」。下端の `.swap-actions` に「★ を編集」`.swap-tidy`(`onTidy`)。
  - **すべて**: `valueGrid`(今の値を `selected`。実験室・自作の問題は `lab`。今の値のチップ `.vg-chip.current` は「いま」の札)。★ の値は下段に「★」。パズルでは上に部品代 `.stock-cost`。押すとそのまま交換する。
  - **★ を編集**: `showEdit` が在庫の全部の値のトグルの格子(`favoriteChipInfo`)に切り替え、見出しの左に「完了」`.swap-back`(★ のタブに戻る)。マスを押すと `toggleFavorite(key)`(盤の部品は変えない)して `grid.update()`。
  - チップは `swapChoice(save, stage, board, part, key): SwapChoice` と `swapChipInfo(choice, favorite?)` で決める: `current` / `swap`(押すとそのまま交換。在庫にある値、実験室・自作の問題は候補のすべて)/ `blocked`(押せない。allowedValues にない・未解放)。`allSwapKeys(save, stage, board, part)` は「すべて」に並ぶ押せる値(今の値を含む。値の順。T253 の ◀ ▶ が使う)、`allSwapCount` はその数。
  - 交換は `selection.ts` の `swapSelected` → `setPartValue`(履歴に 1 件。位置・回転・配線はそのまま)。交換したら閉じる。もう一度「交換」で閉じる(`aria-expanded`)。選択が変わる・部品の値や種類が変わると閉じる(`OpenPop.type`)。
- **種類の交換**: まとまりのある部品では、中身を `swapOwned.ts` の `createSwapFamily({ types, chipInfo, onPick })`(`.swap-owned.swap-family`。在庫の段はない)にする。並べる種類は `swapModel.ts` の `familySwapTypes(save, stage, part)`(今の種類と、トレイに出る仲間 = `placement.ts` の `trayTypeShown(stage, t, save)`)、文字は `FAMILY_MEMBER_LABELS`。替える先の種類が面の上限に達していれば `blocked`。押すと `swapSelected` → `setPartType`(履歴は 1 件。`setLastUsed`)。「⇄ 交換」は `canSwapFamily(save, stage, part)` のときも出す(`SelectionToolbarHandlers.canSwapType`)。
- `screens/hintSheet.ts`: `hintBody(hints, shown, onReveal(n), onGhost?): HTMLElement`(「ヒント k / n」`.hint-count`、`ol.hint-list` に開いた段 `.hint-step`、「次のヒントを見る」`.hint-next`。前の段は残し、最後まで出したらボタンを消して「閉じる」にフォーカス)と純粋な `clampShown(total, shown)`。
- `popover.ts`(DOM): `openPopover(host, anchor: () => AnchorRect | null, body, opts?): Popover { el; reposition(); close() }`。`opts` は `{ title?; className?; width?(既定 340); prefer?() → 'above' | 'below'; onPlace?(side); ignoreOutside?(target) → boolean; onClose? }`。
- `valueSlider.ts`(調整のスライダ): 純粋な `settingToPosition` / `positionToSetting`(0〜`SETTING_STEPS` = 1000)・`stepSetting`・`settingSliderLabel` と、DOM の `createSettingSlider({ preview, commit })`(`preview` は仮の盤面(`override`)で描き直すだけ、`commit` で `pushBoard` を 1 回)。
  - host(`.board-area`)の中に絶対配置(z-index 4)。見出し `.popover-head`(`.popover-title` と ✕ `.popover-close`)と中身 `.popover-body`(スクロール)。外側の pointerdown(`ignoreOutside` を除く)・Esc(window の capture で受けて止める)・✕ で閉じる。パン・ピンチは pointerdown で閉じ、ホイールのズームは `viewport.onChange` → `reposition`。
  - 位置は純粋な `popoverPlace.ts` の `placePopover(anchor, size, area, prefer) → { x; y; w; maxH; side: 'above' | 'below' | 'fill' }`。交換では prefer = ツールバーの反対側で、ツールバーと同じ側か `fill` に出たらツールバーを `.concealed` で隠す。測定の演出中(`.powered`)は CSS で隠す。CSS は `styles/popover.css`。
- `sheet.ts`: `openSheet(host, { title, body, actions, className?, onDismiss?, interceptDismiss?, passKeys? }): Sheet { el; close() }`。下端のシート(`.sheet-overlay` `.sheet`)。外側のタップ・Esc で閉じる。`interceptDismiss(how: 'outside' | 'escape')` が true を返すとそのタップ・Esc で閉じない。広い画面の play では右の列の下部に出る(8.1「広い画面」)。
- `screens/result.ts`: `showResult(host, { stage, result, isLast, coinsEarned, onNext, onShop, … })`、`starItems(stars, answer?, logic?, tolerance?, precision?)`(クリアの星の文言は `clearStarLabel(tolerance = 0.05)` =「誤差 N% 以内」。`judgeTolerance(stage.judge)` が面の許容幅を返す。精度の星は `precisionStarLabel(precision = 0.01)` =「精度 N% 以内」、`judgePrecision(stage.judge)` が面の上限を返す。T225)、`resultMetrics(stage, result, answer?)`、`resultBarText(stars, coinsEarned)`(「クリア! ★★☆ +35 コイン」。コインが 0 なら星まで)。シートのクラスは `.sheet.result`。
  - **たたむ**: 右上の「波形を見る ▾」(`.result-peek`)で、オーバーレイに `.peek` を付けて箱を隠し、下端の `button.result-bar`(`.result-bar-text` と「結果 ▴」)を出す。バーを押すと戻る。広い画面(`.docked`)ではボタンもバーも出さない。
  - **自動でたたむ**: 出してから `AUTO_COLLAPSE_MS`(4 秒。`screens/idleWatch.ts` の `watchIdle(box, ms, onIdle)`)たつか、外側(盤・グラフ・再生の行)をタップするとたたむ。シートの上にポインタがある・シートを開いたあとにフォーカスが移った間は数えない。自動でたたむときはフォーカスを外す。たたんだ間はオーバーレイが `pointer-events: none` で盤・グラフ・再生の行を触れ、`SheetOptions.passKeys?()` でキーも後ろに通る(Esc はバーを開く)。CSS は `styles/clear.css`。
  - 星は横 1 列で 0.25 秒間隔に 1 つずつ点き(reduced-motion では一度に)、ボタンは 1 行(続ける・次の面へ)。次の面がなければ「次の面へ」が「一覧へ」になる。
- **答える**(answer の面): `playHeader.ts` が「答える」(`.answer-button`、`data-action="answer"`)と「測った回数 N / M」(`.measure-count`、超えたら `.over`)を出す。コストの目安の行は出さない。
  - `screens/answerSheet.ts` の `createAnswerFlow({ box, screen, answerButton, countEl, openOverlay, onCorrect })` → `{ measured(); destroy() }`: シート `.sheet.answer` に `choices` を `button.answer-choice[data-choice=i]` で並べ、正解ならシートを閉じて `.answer-stamp` を `CORRECT_HOLD_MS` = 1200 ms(reduced 600 ms)出してから `onCorrect({ stars, tries, measures, budget })`。不正解はシートに `.shake`、`.answer-feedback`、選んだ答えを押せなくする(`.wrong`)。答えた回数・測った回数は play の中だけ(セーブしない)。測った回数は measureController の `onChange` で数える。
  - `playPass.ts` の `createClearHandler(deps)` → `{ pass(m); answered(board, answer) }`(`answered` は `{ passed: true, error: 0, perProbe: [], short: false, stars }` の結果で `applyClear` と結果シート)。`result.ts` の `AnswerStats { tries; measures; budget }`、`ResultOptions.answer?`。
- **クリア**: 「出力」で測定した結果が合格のとき(`measureController` の `onPass`)に `applyClear` して結果シートを出す(合格するたびに出る。2 回目以降は `coinsEarned` が 0)。確定した盤面が目標を満たしただけではクリアにならない。前回の盤面を復元して入っても、`loadReference` で想定解を読み込んでも、出力を押すまでクリアにならない。

### 8.8 面 6〜10 のプレイ対応

- `graphMarks.ts`(graph.ts から export): `switchMarks(stage, board?)`(時刻が決まっている面は `switchEvents` の時刻と「スイッチ ON/OFF」「切替」のラベル。時刻を決められる面は board のスイッチ・切替スイッチの timing から作り、t = 0 の最初の状態は線にしない。ラベルは部品が 1 つなら「スイッチ 閉」、2 つ以上なら「S1 閉」「S2 → 上」)を縦の点線 `.g-switch` で描く。`GraphInput.board` に表示中の盤面を渡す。
- 判定に fromS がある面(ripple・oscillation・fromS 付きの waveform)は fromS より前を薄く塗る(`.g-skip`、「判定しない区間」。判定区間の拡大中は描かない)。fromS 付きの waveform は帯 `.g-band` を fromS 以降だけに描く。oscillation は帯を描かず、目標の破線は全体を描く。
- ripple の面は fromS 以降に「目標の平均 ± tolerance×|平均|」の帯 `.g-band` と「平均 ± rippleMaxV/2」の点線 `.g-ripple-limit` を描く。縦軸の範囲にもこれらを含める。`rippleSummary(stage, target, evaluation)`(ripple でない面・判定なしは null)・`rippleParts(summary)`(「平均 … ✓/✗」「リップル … ✓/✗」)。

### 8.10 テスター

- `tester.ts`(純粋):
  - `TesterState`・`isSteady`(変化の小さい点か)は `board/testerMode.ts` も使う。吹き出しは文字だけ(`testerMode.ts` の `calloutText`。幅は `calloutWidth`、高さは `CALLOUT_H`)。`thumb.ts` は `partCard.ts` が使う。`testerSeries` は使い手がない(オシロの点列は `scopeModel.ts` の `scopeSeries`)。
  - `testerReading(evaluation, point)` → `{ final, min, max } | null`(GND に対する電圧。`evaluation.pointNodes` から節点を引き、`sim.voltages` の全ステップから求める。節点がない点・`issues` がある盤・評価なしは null)、`formatReading(r)`(変化の小さい点 = max − min ≤ 0.02 V または ≤ 2% × max(|max|, |min|) は「3.00 V」、それ以外は「最後 3.00 V(0.00〜4.32 V)」、null は「—」)、`formatDifference(a, b)`(「2 点の差 1.50 V」。最後の時刻の差の絶対値)。
  - `testerSeries(evaluation, point, n = 60)` → `Float64Array | null`(電圧を観測時間で n 点に間引いた列。`testerReading` と同じ条件で null)、`togglePin(pins, p)`(`MAX_PINS` = 2 を超えたら古いほうを消す)、`testerPoints(board, markers)`(ピンを立てられる点 = 接続点 + 配線の線分上のすべての格子点)。
  - `voltageAt(evaluation, point, t)`(`sampleIndex` のステップの電圧)・`formatAtTime(v, t)`(「2.31 V (2.31 s)」)。
- **状態**: `testerState(on, pins)` → `'off' | 'placing' | 'pinned'`(placing = ピンを立てる = ボタンがオン、pinned = ボタンはオフでピンが残っている)。状態は `TesterPins { on; pins }`(初期値 `NO_PINS`)で持ち、`setPlacing(s, on)`(切ってもピンは残す)・`tapPin(s, p)`(placing のときだけ `togglePin`)・`clearPins(s)` で変える(純粋)。
  - pinned の間は編集がふだんどおり。ピンと吹き出しは `pointer-events: none` で盤に描いたまま、描き直すたび(履歴の現在・移動中や調整中の仮の盤面)に `InteractionOptions.evaluate` で読み直し、吹き出しの位置も選び直す。
  - ピンが消えるのは「ピンを外す」・placing で同じ点を押す・面を出る(実験室の盤の大きさの変更は面を開き直すので消える)だけ。セーブには入れない。
- `board/interaction.ts`: `setTester(on)`(入り切り。切ってもピンは残る)/ `isTester()`(placing か)/ `testerPins()`(ピンの数)/ `clearTesterPins()`。ピンと吹き出しを描くのは `board/testerMode.ts`(`TesterMode` に `state()`・`pinCount()`・`clear()`)。
  - `InteractionOptions` に `evaluate(board)`(play.ts が、まだ評価していない盤面ならその場で評価して返す。ピンがあるときだけ呼ぶ)と `onTesterDiff(text | null)`。
  - ピンを立てる状態では、格子点のタップでピンを立てる(`.tester-pin`。赤い輪と吹き出し `.tester-callout`、2 本目は破線)。部品の本体のタップは押した位置に近いほうの端子にピンを立てる(`TesterMode.pinOnPart`)。選択はしない(入れたときに選択を外す)。配線を引く・部品を動かすドラッグはせず、どこからのドラッグもパン。
  - トレイの品物を押す・トレイからドラッグする(`setArmed`・`trayDrag`)と、ピンを残してオフにし `onToolChange()` を呼ぶ。ピンの数が変わったときも `onToolChange()`。一時停止の時刻が変わったら、ピンがあれば描き直す。
- **ブラックボックス**: `testerMode` の `pinAt` は箱の端子(つないでいなくても)にピンを立てられ、箱の中の点には立てない。`hiddenAt(world)`(`blackBoxMark.ts` の `boxHiddenAt`)が true の点をテスター中に押すと `BOX_HIDDEN`「中は見えません」をバナーに出す(gesture.ts → `selection.flash`)。
  - 箱の見せ方は `ui/board/blackBoxMark.ts`: `renderBlackBox(box)`(`.blackbox` と「?」。配線・部品より下)・`renderBoxTerminals(box)`(`.blackbox-term`。配線より上)・`boxFrame`・`withBoxContents(board, box)`・`outsideBox`。`renderBoard` の 8 番目の引数 `box`(既定 `stage?.blackBox`。想定解を見るは `stage.blackBox` を渡す)があれば、box- の部品・配線は描かず、浮いた端点・つながっていない端子・接続点は箱の中身を足した盤面で決めて箱の中のものは出さない。配線は箱の端子に吸い付く(`wirePlan` の点に端子を足す)。
- `play.ts`: `.board-tools` に「テスター」ボタン(`.board-tester`、`aria-pressed`、ピンを立てる間は `.on`。ピンを刺したままオフの間は `.has-pins` で `data-pins` の印)と「ピンを外す」(`.tester-clear`、ピンがあるときだけ)。
  - 2 つは `screens/playBoardTools.ts` の `BoardToolButtons.testerGroup`(`.tester-group`)に入れ、「ピンを外す」はテスターの真上に浮かせる。再生の行を出している間は `testerGroup` ごと再生の行に移す(`measureController`・`playbackController` の `tester` は `HTMLElement`。そこでオンにしても電流の流れは止めない。道具の行でオンにすると止める = `attachBoardTools` の第 4 引数 `onTesterOn`)。
  - 「範囲」「消す」「＋ 測定点」を押すとピンを立てる状態は切れる(ピンは残る)。読みは観測時間全体から。「2 点の差」と案内文はグラフの状態の行 `.graph-status` に出す(手がかりがあればそちらが優先。ピンを立てる間は案内か差、刺したままの間は 2 本あるときの差だけ)。クリアの判定には使わない。

### 8.10b オシロ(T257)

- 出す面: `puzzleView.ts` の `canScope(stage)` = `canViewPuzzle` の面 + ブラックボックスの面(左の軸が電圧なら)。実験室・単元の面には出さない。
- `scopeModel.ts`(純粋): `ScopePins { ch: [点 | null, 点 | null]; order }`(`NO_SCOPE_PINS`)、`tapScopePin(pins, p)`(立っている点なら外す・空いたチャンネルへ CH1 → CH2・2 本なら先に立てたほうを移して番号を保つ)、`clearScopePins`、`scopePinCount`、`scopePinsKey`、`scopeSeries(evaluation, point, win, n) → Series | null`(`pointNodes` の節点の電圧を窓 win の n 点で。節点なし・評価なし・検証エラーは null)。
- 盤: `board/scopeMode.ts` の `createScopeMode(ctx)`(ピンを立てる状態・ピン・絵 `.scope-pin.ch-N` = チャンネルの色の輪と「1」「2」の札。吹き出しなし。ピンは面を開いている間だけ)。`BoardInteraction` に `setScope(on)`・`isScope()`・`scopePins()`・`clearScopePins()`、`InteractionOptions.onScopeChange?()`(ピンが変わるたび)。テスターとオシロの立てる状態は同時に 1 つだけ(`setPinTool`)。gesture・tapGesture は `PinTool`(`testerMode.ts`。オンのほうに立てる。立てられる点はテスターと同じ)を受け取る。
- グラフ: `GraphInput.scopeLines?: ScopeLine[]`(`{ ch; evaluation; point; hidden; toggle; faded }`)。`graphScope.ts` の `scopeTraces(lines, win, n)`(線が取れたチャンネルだけ。点は出力と同じ窓・点の数)・`scopeRangeSeries`(出している線だけ。左の軸の範囲に入れる)・`scopeLegendItems`(「オシロ1」「オシロ2」。`OwnToggle` の key `scope1`/`scope2`、隠すと `.off`)・`appendScopeLines`(`.g-scope.ch-N`、出力の線の上、太さ 1.5、`faded` は `.faded` = 不透明度 0.55)。色は `--scope-1`・`--scope-2`(`styles/scope.css`)。演出中(reserve)は描かない。判定・🔊・CSV・再生の輝点には入れない。
- 画面: `screens/scopeTool.ts` の `createScopeTool({ refresh, measured, setStatus, evaluate, present }): ScopeTool { attach(interaction); lines(evaluation, faded); early(); key(); changed(); sync() }`(チャンネルの出し隠しを持つ)。`MeasureControllerOptions.scope` に渡し、measureController は `measure.last()` の評価(`status !== 'none'`)から `lines(ev, trace === 'ghost')` を作り、`key()` を描き直しの鍵に入れる(ピンを立てるとすぐ描き直す)。
- **出力の前でも線を出す**: まだ出力していない(`measured()` が false)ときにピンを立てる・動かすと、`changed()` が `evaluate(present())`(出力と同じ評価)でいまの盤を評価し、`early()` がその評価からオシロの線だけを作る(判定・星・結果・🔊・OUT の線は出さない。縦軸の範囲もオシロの線から)。評価のあとに盤を変えると線は薄く(`faded`、0.55)、盤を変えるたびの再評価はしない(次にピンを立てる・動かすと評価し直して濃く戻る)。解けない回路は線なし。「出力」を押したあとは最後の出力の評価から描く。
- パズルの面は「出力」を押すと電圧の拡大を「全体」に戻す(`labView.ts` の `resetVolt`。`volt: null` で上下の移動も消える。実験室は変えない)。
- 状態の行: ピンを立てる間は `setScope(true)` で「点をタップすると、その電圧の波形がグラフに重なります(2 本まで)」。

### 8.11 上限の見せ方と想定解

- `placement.ts`: `availabilityReason(save, stage, board, key)` → `'ok' | 'stageLimit' | 'inventory'`(`AvailabilityReason`)。置けるなら ok、その種類を置いた数が面の上限に達していれば stageLimit、そうでなくその品物が在庫にない(trayItems に出ない)なら inventory。自由な面では電池だけが stageLimit になる。
- `screens/result.ts`: `ResultOptions.onReference`(結果シートの「想定解を見る」)と、一覧用の `remainingStarsText(cleared, stars)`(「あと: 精度・コスト」。クリア済みで星が欠けている面だけ。それ以外は null)。`screens/stageSelect.ts` が星の下に `.stage-rest` で出す。
- **面の一覧**: `screens/stageSelect.ts` はスクロールする箱 `.stage-worlds` に、ワールド(`stages/worlds.ts` の `groupByWorld`)ごとの `section.stage-world` を並べる。
  - 見出し `h2.stage-world-head` は 番号・題・表示の番号の範囲(`displayNo` の最初〜最後)・右端に `worldStarsText(worldStars(save, stages))`(`.stage-world-stars`、全部取ると `.complete`)。
  - その下の `.stage-grid`(幅 520 px 以下は 2 列、それより広いと `repeat(auto-fill, minmax(200px, 1fr))`。一覧の間だけ `#app:has(> .stage-select)` で幅の上限を 1100 px に広げる)に `button.stage-card` を並べる。1 枚に 番号・題名・サムネイル `.stage-thumb`・星と「あと: …」・新登場の素子(`stage.debut` の種類を `symbolIcon` + 名前、`.stage-debut`)。
  - クリア済みは `.cleared`、鍵のかかった面は `.locked`(`disabled`。鍵の印と `lockText(id)` の「面 N をクリアすると解放」(N は `displayNo`。条件が 2 つなら「面 N か面 M をクリアすると解放」。`unlockSources` から作る)`.stage-lock`)。サムネイルは面ごとに 1 回作って複製する。
  - 目次の共通の部分(T235・T236): 純粋な `ui/sectionNav.ts` の `SectionNavItem { id; title; sub; got; total; complete; locked }`・`sumItems(items)`・`activeSectionId(tops, scrollTop, threshold)`(見出しが `scrollTop + threshold` 以下の最後の項目。なければ最初)。
  - ワールドの目次の中身は `ui/worldNav.ts` の `worldNavItems(save, groups)`(`sub` は「面 1〜8」、星は `worldStars`、鍵は最初の面の `canPlay`)・`totalStars`(= `sumItems`)。`worldStars` / `worldStarsText` もここ(`stageSelect.ts` は再輸出)。
  - DOM は `screens/sectionNavView.ts` の `createSectionNav(list, { ariaLabel, headSelector, idOfHead, label, statText })` → `{ el, render(items, { text, label }), sync(), pin(id), jump(id), destroy() }`。`nav.section-nav` の先頭に合計 `.section-nav-total`、続けて `button.section-nav-item`(`data-section-id`、`.complete` / `.locked`、光る項目は `.active` + `aria-current="true"`。中は `.section-nav-no`・`-title`・`-mark`・`-size`(`sub`)・`-stat`・`-bar`)。一覧と目次は `div.stage-body` に入れる。面の一覧は `aria-label="ワールドの目次"`、見出しは `.stage-world-head#world-N`。
  - 押す(`jump`)と一覧の箱を見出しが上に来る位置へ `scrollTo`(アニメーションなし)し、その項目を `pin`(利用者がスクロールするまで光らせる)。光る項目は箱の `scroll` を `requestAnimationFrame` で間引いて決める(しきい値は箱の高さの 1/3、一番下の 1 画面分では箱の下端まで広げる)。光る項目が目次の外に出たら目次の `scrollLeft` / `scrollTop` だけ合わせる。面から戻ったとき(`selectFocus`)はその面のワールドを `pin`。
  - 切り替えは `styles/sectionNav.css` の `@media (min-width: 900px)` だけ: 以上は左に幅 200 px の縦の目次(題は … で切り、`sub`・数・細い進み具合の棒。目次の中だけスクロール)、未満は一覧の上に横に流せる番号だけのチップのバー。
- `screens/reference.ts`: `showReference(host, { stage, board, onBack })`。`createReferenceSvg(stage)` が想定解(固定部品込み)を `renderBoard` で読み取り専用の svg に描き、viewBox は `contentBounds`。`costComparison` / `costVerdict` は「想定解 65 コイン / あなた 65 コイン」と一言。`play.ts` は結果シートから開き、「結果にもどる」で結果シートを開き直す。
