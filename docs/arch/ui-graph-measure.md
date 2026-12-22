# アーキテクチャ 8 節 UI: スペクトルの区間・measureController・電位の色・電流の表示(8.5 の後半・8.5b)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。 8.5 の前半(グラフの描画・試し表示・測定・演出と再生)は `ui-graph.md`。

#### スペクトルの区間と時刻での描き直し(T278)

- `GraphInput.timeS?`(再生の時刻。再生がなければ観測時間の右端)を `renderSpectrumGraph` が `spectrumWindow(labView, durationS, timeS)`(`labView.ts`)に渡して区間を決める。枠の右上に区間を `.g-spec-span`(`.g-note`)で出す(「t = 300 ms のまわり 50 ms」「0〜600 ms の全体」。`spectrumSpanLabel`)。
- `screens/spectrumFollow.ts` の `createSpectrumFollow({ active, redraw, schedule? }): { request(t); cancel() }` は、時刻が変わるたびの `request` を 1 フレーム 1 回(requestAnimationFrame)にまとめて `redraw` する。`measureController` が、`playback` の `onTime`(1 回目の掃引・▶ 発音・シークバー・キー)と `onClose` から `request` する。`active` は「スペクトル・`fftSpan` が null でない・測定が今の盤面と合っている(fresh)・試しの線なし」のときだけ。区間が全体なら時刻では描き直さない。
- スペクトルのグラフの上のドラッグ・タップは周波数の読み(`graphSpectrum.ts` の `hit`)で、再生の時刻は動かさない(`timeAtX` は波形以外で null)。

#### measureController

- `screens/measureController.ts`: `createMeasureController({ stage, runButton, infoEl, onHints, graphSvg, graphBody, boardSvg, lockEls, getPresent, evaluate, ensureGraphOpen(測れたときに毎回), onPlaybackClose?(✕ か Esc で再生の行を閉じた。盤の編集では呼ばない), onPass, getZoom, zoomButton?, liveButton?, getLive?, getLiveInset?, getShown?, onSwitchTime?, onPlayback?, corner?, tools?, tester?, labView?, onToggleProbe?, onMoveCursor?, onChange? }): MeasureController { start(animate?); skip(); busy(); hasRun(); measuredBoard(); last(); geometry(); refresh(ev?); stopFlow(); playback(); playbackKey(k); boardTime(board); reattach(); destroy() }`。
  - `playback()` が `PlaybackView | null`、`onPlayback(view | null)` が段階と時刻の変化を知らせる。`boardTime(b)` は盤を描き直すときのスイッチの時刻(再生中は再生の時刻、測定した盤面なら最後、違えば 0)、`reattach()` は盤を描き直したあとに流れの層を付け直す。見せ方は `getZoom()` で毎回読む(変わったら `refresh()`)。
  - 「▶ 出力」ボタン(`.graph-run`、見出し行の左。グラフを畳んでいても見える)。検証エラーがあるか評価が来る前は押せない。押すと確定した盤面(`history.present`)を測定する。測定後に盤が変わる(stale)と、ボタンに `.run-dot` を付け、前回の線を薄く残し、見出し行を「前回: …」にする。
  - **演出**(1 回目の再生 `first`。×1 で max(観測時間, 2 秒)): グラフを開き、`lockEls`(ヘッダー・盤・トレイ)を `inert` にして編集を止め、盤の svg に `.powered` を付けて掃引する。同時に電流の流れを見せる(`start` で `flowSource` を作って `flowLayer` に渡す。時刻が変わるたびに `flow.setTime(t)`・`onSwitchTime(t)`・`onPlayback(view)`。一時停止の間も流れは止めない)。
  - 「出力」の直後から、測定した盤面と今の盤面が同じ(`'fresh'`)の間は、道具の行の代わりに再生の行を出す。fresh でなくなると再生を止めて道具の行に戻し、流れも止める(元に戻して fresh に戻っても、再生の行は次の「出力」まで出さない)。✕ で閉じたあとは最後の時刻の流れを流し続ける。`stopFlow()` は道具の行のテスターをオンにしたとき play.ts が呼ぶ。`flowLayer` は `renderBoard` が svg を作り直すと外れるので、play.ts の `draw` が `reattach()` を呼ぶ。
  - グラフをタップすると 1 回目を飛ばして結果へ進む。`prefers-reduced-motion` では演出なしで線を描いてすぐ結果へ(再生の行は ⏯ なしで出す)。
  - **合格**: 掃引のあと帯を `GLOW_MS`(0.6 秒)緑に光らせ(`.graph-svg.glow`)、中央に「一致!」のスタンプ(`.g-stamp`、`role=status`)を出し、掃引の終わりから `PASS_HOLD_MS` = 1200 ms 待って `onPass` を呼ぶ。待つ間にグラフをタップするとすぐ進む。reduced-motion は掃引なし・`PASS_HOLD_REDUCED_MS` = 600 ms で進む(不合格はすぐ)。`start(false)`(開発用)はスタンプなし。待つ間も `busy()` は true。不合格の手がかりは `onHints` で渡し、play が状態の行に出す。close なら誤差を `--accent` 色(`.near`)にする。ショートは手がかりなし。
- `screens/graphStatus.ts`: `createGraphStatus({ row, overlayHost, area }): GraphStatus { setHints(hints | null); setTester(on, diff | null); setScope(on); destroy() }`。状態の行 `.graph-status`(高さ 22 px 固定)の中身を 手がかり > オシロの案内(8.10b)> テスターの「2 点の差」/ 案内文(`.tester`)> 空 の優先順で決める。手がかりは 1 行目だけを出し(close なら先頭に「おしい!」`.hint-close`、2 行以上なら末尾に「…」)、行(`role=button`)のタップ・Enter で全文 `.graph-status-full` をグラフ本体の上に重ねる。もう一度タップ・グラフの外の pointerdown で閉じる。
- `play.ts`: 評価は検証エラー・ショートの警告・試しの線・LED の光のために回す。評価が変わる・確定した盤面が変わる・グラフの大きさが変わるたびに `measure.refresh()`。ショート警告(`.short-warning`、`judge.short` で表示)は今の盤面の評価に従う。
- `screens/evalScheduler.ts`: `createEvalScheduler({ stage, isPreview, onEvaluated, quiet?, … }): { schedule(board); evaluateNow(board); peek(board); last(); hold(on); destroy() }`。1 フレーム 1 回にまとめ、同じ参照は再評価しない。`hold(true)` の間(T289。鍵盤のパネルのつまみをつかんでいる間と、盤で部品・配線・OUT のタグなどをドラッグしている間。`play.ts` が 2 つの理由のどちらかがあれば休ませる。ドラッグは `InteractionOptions.onMoving(moving)`)は `schedule` が最新の盤面を覚えるだけで評価せず、`hold(false)` で覚えた盤面があれば次のフレームに 1 回評価する(`evaluateNow`・`peek` は休んでいても評価する)。評価ずみの盤面に `schedule` し直したとき(ドラッグを置けずに戻したとき)は、覚えていた仮の盤面を捨てる。仮の盤面は重いとき間引く(`SLOW_EVAL_MS`・`THROTTLE_MS`)。

#### 電位の色・電流の札

- `ui/board/potentialLayer.ts`: `createPotentialLayer(svg): PotentialLayer { show(board, evaluation, netlist, range, whole?); setTime(t); reattach(); stop(); destroy() }`。`board` は固定部品込み(`focus` で切り取った盤なら、`whole` に切る前の盤。T344)。
  - 配線の層 `.pot-wires`(`line.pot-wire` と接続した端点の丸)と、端子・接続点・マーカーの点の丸と 2 端子の部品の本体(`g.part` の記号を写した `.pot-body`。端子 a → b の `linearGradient` を当てる。抵抗・インダクタ・ダイオードなどはなめらか、コンデンサ・電池・信号源・スイッチは 50% で切り替え)の層 `.pot-top`(svg の末尾)。どちらも `pointer-events: none`。
  - 色は `potentialColor(f)` = `color-mix(in oklch, var(--pot-high) f%, var(--pot-low))`、不定は `POTENTIAL_NONE` = `var(--pot-none)`(`base.css`)。スイッチは演出中に記号が描き直されるので `setTime` が写し直す。
- `ui/board/chargeLayer.ts`(T363): `createChargeLayer(svg, scale = 1): ChargeLayer { show(board, sim, netlist); setTime(t); reattach(); stop() }`。コンデンサ・可変コンデンサの極板の外側に ± を 5 個まで並べる層 `.charge-layer`(`.led-glow-layer` があればその前、なければ svg の末尾。`pointer-events: none`)。字は部品を回しても回さない。色は `--flow-mark` の単色(赤・青は電位の色)で、後ろの配線は `--board-fill` の丸で隠す(`charge.css`)。時刻は電位・電流と同じ `sampleIndex`(平均しないので、速い信号では ± が速く入れ替わる)。potentialController と `learnCircuit.ts`(倍率 1.1)が使う。
- `screens/potentialController.ts`: `createPotentialController(stage, boardSvg)` が電位の層・コンデンサの電荷の層・凡例・電流の札をまとめ、`begin(m, source)`・`setView(view)`・`reattach()`・`stop()`・`destroy()` で measureController につなぐ。`reattach()` は電流の層より先に付け直す。`issues`・ショートのときは何も出さない。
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
