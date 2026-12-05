# アーキテクチャ 8 節 UI: 実験室・学ぶ(8.14・8.15)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

### 8.14 実験室

#### 入口・状態・play 画面

- 入口: パズル・学ぶの一覧のヘッダー(`homeHeader`)の `button[data-action="open-lab"]`「🔬 実験室」(`aria-label="実験室"`。幅 559 px 以下は「🔬」だけ)。いつでも開ける。押すと `gotoStage(store, LAB_STAGE_ID)`。
  - 実験室の「←」は `gotoHome`(開いたときのホームのタブへ)。設定・回路のファイル・問題にする・試しから戻るの入り直しは `reenterStage(store, id)`(`home` を変えない)。
- `state.ts`: `gotoStage` は実験室のとき `save.lab.board` を `migrateLabBoard(board, save.lab.source)` と `fitLabBoard` に通して復元し(手持ちには合わせない)、保存がなければ `labInitialBoard()` で始める。`saveBoardNow` は `stageId === LAB_STAGE_ID` なら `saveLabBoard`。`replaceBoard(store, board)` は履歴に積まず今の盤面を差し替える。
- `play.ts` は `stage.lab` で分ける: ヘッダーは「実験室」・「ヒント」・コストの目安なし。
  - 信号源は盤の部品で、選ぶとツールバーに「設定」(`data-action="source"`。`InteractionOptions.onSourceSettings(partId)`)。`screens/sourceSheet.ts` の `openSourceSheet(host, store, partId)` が `screens/labMode.ts` の `openLabSource(host, current, onPick)`(波の形・大きさ・速さ。`.lab-chip` の `aria-pressed`)を開き、選ぶたびに `setPartParams`。開いている間の変更は履歴 1 件にまとめる(最初の変更で `pushBoard`、あとは `replaceBoard`)。 「AM」の行(なし / 声 100・150・200 Hz。深さは `LAB_MOD_DEPTH` = 0.5 固定。雑音・はじいた音のときは隠す)。波の形に「はじいた音」(`pluck`。t = 0 に 1 回はじく。補足の一文を出し、選ぶと mod を外す)と、足す波があるときの「足す波の AM」の行(T218。`withMod`・`withExtraMod`・`LAB_MOD_HZS` は `stages/lab.ts`)。
  - トレイ: 種類は `labUnlockedTypes()`(電池・実験室だけの種類・置けるすべて。`trayTypes`)、値は候補のすべて(`trayItems`)・買うは出さない・置く値は最後に使った値 → ★ → 既定(`defaultPlaceKey`)。置いたあと値のある部品は、パズルと同じ「★ お気に入り」「すべて」のタブ(格子は `lab`: コンデンサは 1 nF〜)。実験室だけの値には ★ を付けられない。交換のチップは `SwapChoice` の `swap`。
  - ショップは実験室から来たとき盤の品物を売れなくしない(`sellableOf`)。
  - `screens/playHistory.ts` の `attachHistoryButtons` は元に戻す・やり直す・全消去。
- 実験室は合格にしない: `measureController` は `onPass` なし・結果シート・星・コインなし。`measureTrend`・`measureHints` は null。

#### 設定・盤の大きさ・回路のシート

- 盤の大きさ(小 15×13・中 21×15・大 27×19): `labSettingsSheet.ts` の `applyLabResize(store, current, to): string | null` が `stages/labResize.ts` の `resizeLabBoard(board, from, to): { board } | { error }`(純粋)を呼ぶ。
  - 下端をそろえて部品・配線・`markerMoves` を dy = to.rows − from.rows だけずらす。盤の外・レールの行に出るもの、動かしていない OUT の新しい位置(x = cols − 3)にある部品は error。最後に `validateBoard`。
  - 成功なら盤面と設定を保存して `gotoStage` で入り直す(履歴は初期化)。失敗なら理由を `.lab-error` に出して何も変えない。
- 一覧にない値: 設定のシートの観測時間(`LAB_DURATIONS`)と信号源の設定の大きさ・速さ・AM・足す波(`LAB_AMPLITUDES`・`LAB_HZS`・`LAB_MOD_HZS`)は、いまの値が一覧になければ `withCurrentValue` でその値も項目に足し、選ばれた状態で出す(一覧から選び直せば一覧の値)。観測時間を選び直すと `LabSettings.dtS` は外す。
- 回路のシート: 「📁 回路」→ `openLabFiles`(詳しくは docs/decisions-log.md の「名前を付けて保存」)。
  - 「ファイルに書き出す」(`<名前>.circuit.json`。`ui/download.ts` の `downloadText`・`safeFileName`)と「ファイルから読む」(`input[type=file]`)。`game/labFile.ts` の `parseLabFile` で検証し、エラーは `.lab-error` に「読み込めません: 理由」と出して何も変えない。成功なら `importLabFile` で今の盤面を「(自動退避) 日時」で slots に退避し、ファイルの回路を(名前が重なれば「 (2)」を付けて)開いて入り直す。
  - 末尾の「📚 回路例を開く」(`button[data-action=lab-examples-open]`)は回路例の画面へ(下の「回路例」)。
  - 「📝 問題にする」(`button[data-action=lab-make]`)は下の「問題を作る画面」へ。
- CSV: グラフの見出し行の「CSV」(`.graph-csv`、`screens/labCsvButton.ts` の `createCsvButton`。実験室だけ・測定したあとだけ。`MeasureController.last()` の測定)→ `<名前>-wave.csv`(`ui/waveCsv.ts` の `waveCsv`)。

#### 回路例

- 入口: 実験室のヘッダーの `button[data-action=lab-examples]`「📚 回路例」(狭い画面は「📚」だけ。設定・回路のボタンも同じく狭いとアイコンだけ)と、回路のシートの「📚 回路例を開く」。`state.ts` の `gotoLabExamples(store)`(盤を保存して `screen: 'labExamples'`)・`leaveLabExamples(store)`(実験室へ。`home` は変えない)。
- 並びのモデル(純粋。`game/labExamples.ts`): `labExampleGroups(save): LabExampleGroup[]`(見本 id 0 → ワールド。項目 `LabExampleItem { key; kind; stageId?; worldId; no; name; open; sound; note? }`。鍵は `sampleKey(title)` = `sample:<題>`・`stageKey(id)` = `stage:<id>`。開けるのは見本と、クリア済みか全開放の面。名前はクリア済みなら `circuitName`、まだなら面の題名)・`labExampleFile(key): LabFile | null`(毎回新しく作る。面は `stageExampleFile`)・`labExampleParts(key)`/`partTypesOfBoard(board)`(電池・信号源・電流計・スピーカーを除き `PART_TYPES` の順)・`partChips(types, max = 4)`・`isLabExampleKey`・`canOpenExample(save, key)`。
- 開く・戻す(純粋): `openLabExample(save, key, now)`(盤が初めのままでなければ「(自動退避) 日時」で退避し、回路例を新しい名前で開いて `LabSave.example` に鍵を持つ)・`resetLabExample(save, key)`(盤と設定を最初の形に。名前・保存した回路はそのまま)・`labHasWork(save)`(開くと置き換わる盤か。部品があり、初めの盤ではない。キーの順は見ない)・`labExampleBarText(save, board)`(札の文。鍵がなく盤が空なら null)。
- 画面(`screens/labExamples.ts` の `mountLabExamples`。`.screen.stage-select.lab-examples`): ヘッダー「← 回路例」(`[data-action=lab-examples-back]`)・目次(`createSectionNav`。見本は id 0・番号の欄「見」。数は「開ける n / m」。`labExampleNavItems`)・欄は見本 → ワールド(`h2.stage-world-head#lab-ex-world-N`)。カード `button.stage-card.lab-ex-card[data-example-key]`: 面番号(見本は「見本」)・名前・小さな図(面は `thumbOf`。見本は見どころの文)・部品(`.lab-ex-parts`。4 つ + 「ほか n」。開けるカードだけ)・音の面は ♪(`.lab-ex-sound`)。開けない面は薄く、錠前と「面 N をクリアすると並びます」で押せない。押すと、`labHasWork` なら `confirmDialog`「今の盤面は置き換わります(保存した回路は残ります)」を出してから開き、実験室へ戻る(`pickLabExample`)。
- 探す・絞る(`game/labExamplesFilter.ts`・純粋): `ExampleQuery` = { text, parts: PartType[], sound }。`filterExamples(items, query)`(text は名前・開けるカードは面の題名・画面の面番号「30」「面 30」(番号は前方一致)に部分一致。NFKC・小文字・空白除去。parts は全部使う回路だけ。sound は音の面だけ。開けない面も対象)・`filterGroups(groups, query)`(0 件の欄は出さない)・`usedPartTypes(groups)`(チップに出す種類)・`NO_QUERY`・`isFiltering`。絞り込みの状態はセーブしない。
- お気に入り・最近(`game/labExamplePins.ts`・純粋): `toggleFavorite(save, key)`・`pushRecent(save, key)`(`openLabExample` が呼ぶ。5 つまで)・`pinnedGroups(groups, save)`(欄 id −1「お気に入り」・−2「最近開いた」。空は出さず、知らない鍵は飛ばす)・`cleanKeyList`。
- 画面の追加(`screens/labExamplesFilterBar.ts` の `createFilterBar(types, onChange)`): 目次の下に `input.lab-ex-search[type=search]`(欄は作り直さない。説明・探す欄は一覧の箱 `.stage-worlds` の中にあり、スクロールで流れて目次だけが残る。描き直す欄は `.lab-ex-sections`)と `.lab-ex-chip` の行(「♪ 音」`[data-chip=sound]`・「部品で絞る ▾」`[data-action=lab-ex-parts-toggle]`(`aria-expanded`。選んだ数を「(2)」で出す。開閉はセーブしない)・「絞り込みを消す」。部品のチップ `[data-chip="part:<type>"]`(`aria-pressed`)は開いたときの次の行)・(`[data-action=lab-ex-clear]`。絞っていないときは隠す)。0 件は `.lab-ex-empty`「合う回路例がありません」。先頭の「お気に入り」「最近開いた」の欄(見出し `#lab-ex-pin-N`。目次には出さない)も絞り込みに従う。開けるカードの右上に ★(`button.lab-ex-star[data-star-key]`。`aria-pressed`・`aria-label`)。
- 札(`screens/labExampleBar.ts` の `createLabExampleBar(store, host)`。`play-main` の先頭に `.lab-example-bar[data-role=lab-example-bar]`): 「回路例: 面 39 …」と「↺ 元に戻す」(`[data-action=lab-example-reset]`。確かめてから `resetLabExample` して入り直す)。出るのは `LabSave.example` があり盤に部品があるとき。
- `LabSave.example?: string`(`progress.ts`)は、`saveLabSettings` で観測時間・盤の大きさが変わる、`saveLabBoard` で盤が空になる、`openLabSlot`・`newLabCircuit`(ファイル・URL・保存した回路・回路例を開く)で外れる。部品の移動・値の変更・熱雑音では外れない。`save.ts` は `isLabExampleKey` を通る鍵だけ読み、古いセーブ(なし)はそのまま読む。

#### 問題を作る画面

- `ui/customDraftStore.ts` の `startDraft(settings, board)` を呼んで実験室を入り直す。`currentDraft()` が非 null の実験室では play.ts が `screens/customMaker.ts` の `mountCustomMaker` を重ねる(`.play.making`)。下書きは画面の外(モジュール変数)にあり、セーブしない。
- 盤の上に `.maker-capture`(盤の操作を止め、タップした部品を `toggleRemoved` で外す・残すに切り替える。外す部品は `.maker-out` で薄く + ×)、上端のバナー、グラフとトレイは隠す。下(広い画面は右の列)の `.maker-overlay` のパネルに題・目標の文・作り方・同じ種類・合格の幅・判定の始まり・ヒント 3 行と「やめる / 試しに遊ぶ / 保存」。
- 純粋ロジックは `stages/customDraft.ts`(`CustomDraft`・`newDraft`・`defaultRemoved`・`toggleRemoved`・`defaultGoal`・`probeLabels`・`stageFromDraft`・`CUSTOM_TITLE_MAX` 20・`CUSTOM_PREVIEW_ID` 999)。
- 「試しに遊ぶ」は面を id 999 で `setDynamicStage` して遊ぶ(`saveBoardNow` は 999 を保存しない。クリアしても記録・コインなしで、結果シートのボタンは「問題を作る画面へ」。ヘッダーの「←」も `reenterLab` で作る状態の実験室へ)。「保存」は `addCustomStage`。

#### グラフの測定点・表示

- グラフ(`graph.ts`): `stage.lab` では目標・帯・判定区間・「目標」の凡例を描かず、縦軸の基準は `labBaseRange(board)`(信号源の振れと 9 V)。出力・試しの線は列ごとの最小・最大の帯(8.5)。`labCoarseNote` は measureController が `GraphInput.note` に渡す。見出し行は `labParts.ts` の `labHeadParts`(測定点ごとに「OUT1 −4.24〜4.59 V」。ショートは「ショート」)。
- **測定点の足す・消す**: 最大 3 つ(OUT1〜OUT3)・最小 1 つ。名前は `Evaluation.probeLabels`(消した測定点を除く)、線の色・線種は残っている測定点の並びの順(`probe-0`〜`probe-2`。3 本目は `--out-3` の一点鎖線)。凡例は測定点ごとに 1 項目(`graphLegend.ts` の `probeLegendItem`・`appendLegend`)。
  - 操作は `board/probeEdit.ts` の `createProbeEdit(ctx, flash)`(`InteractionCtx.probeArmed`・`selectedMarker`)。盤の道具の行(`.board-tools.lab-tools`)の「＋ 測定点」(`.board-probe`、`aria-pressed`・足せないときは `disabled`。`interaction.setProbeArmed`・`isProbeArmed`・`canAddProbe`)を押すと「置く」状態になり、盤のタップで `markerAddCheck`(履歴 1 件。置けなければ理由を flash)。
  - 測定点のタグのタップで選び(`.marker-sel`)、そばのツールバー(`ToolbarTarget` の `kind: 'marker'`)に「削除」だけ(最後の 1 つは `disabled`)。Delete・Backspace でも消せる、Esc で外す。タグのドラッグで動かす(OUT は 3 つとも動かせる)。
- **電流のグラフ**: `ui/graphProbes.ts`(純粋)の `graphProbes({ stage, measured, live, view, toggles }): { out; live; mixed; unit(side) }`。`out`・`live` は線の並びごとの `ProbeSet { desc: { kind; label }[]; hidden(p); side(p); current(p) }`。
  - パズルの面・単元の面は `stage.probes` から、実験室・ブラックボックス(`measuresOnly`)は測った評価の `probes`/`probeLabels` から(電圧 → 電流計)。`renderGraph` はこれで軸(電流は右の mA)と出し隠しを決める。
  - 右の軸は右の測定点を 1 つでも出しているときだけ、色は出している右の 1 本目。右の余白(32 px)と凡例の右端は、実験室ではいつも取る(枠の幅・凡例の折り返しが変わらない)。
  - `LabGraphView.hiddenCurrents: readonly string[]`(隠している電流計の名前。既定は空)・`isProbeHidden(view, p, current?)`・`toggleCurrent(view, name)`。`LabScope.toggle(p, current?)`・`GraphInput.onToggleProbe(p, current?)`・`MeasureControllerOptions.onToggleProbe(p, current?)`(実験室の電流だけ名前を渡す)。`measureController` の `labViewKey` に `hiddenCurrents` を入れる。
- **表示の状態**: `ui/labView.ts` の `LabGraphView { hidden; hiddenCurrents; time; volt: { div; shift } | null; cursors; mode; freqAxis; vAxis }`・`DEFAULT_LAB_VIEW`・`toggleHidden(view, p)`・`isHidden`・`visibleItems(items, view)`(純粋)。
  - 持ち主は `screens/labScope.ts` の `createLabScope(onChange, durationS): { get, set, toggle, follow(t) }`(play.ts が実験室・単元の面・パズルの面(`puzzleView.ts` の `canViewPuzzle`)で作り、`MeasureControllerOptions.labView`・`onToggleProbe` に渡す。型は `screens/measureTypes.ts`)。観測時間を変えると画面ごと作り直すので表示の状態は初期値に戻る(盤の編集では保つ)。
- **水平カーソル**: `LabGraphView.cursors`(0〜2 本、電圧 [V])。`labView.ts` の `cycleCursors(view, range)`(0→1→2→0 本)・`moveCursor(view, i, v)`・`cursorReadout(cursors)`(「A 2.50 V B −1.20 V ΔV 3.70 V」)・`voltToY`/`yToVolt`。
  - `GraphGeometry.yAt(v)`・`vAt(y)` が縦軸の写像。層は `graphHCursor.ts` の `createGraphHCursor(svg, { onMove }): { show(geometry, values); hide() }`(`.g-hcursor` の破線・取っ手 `.g-hcursor-handle`(`role=slider`、↑↓ で範囲の 1/100)・`.g-hcursor-hit`・`.g-hcursor-readout`。範囲の外の電圧は取っ手を端に寄せて ▲▼)。
- **拡大**: 純粋な `labView.ts` の `TIME_DIVS`(1-2-5、10 µs〜5 s)・`VOLT_DIVS`(1 mV〜5 V)・`TIME_GRID` 10・`VOLT_GRID` 8・`selectableTimeDivs(durationS)`・`timeWindow(view, durationS): { t0; t1 }`(graphRange の同名関数とは別物で、graph.ts は `labTimeWindow` として import)・`zoomTime(view, dir, durationS, at)`・`panTime`・`followTime(view, t, durationS)`・`zoomVolt(view, dir, autoSpan)`・`shiftVolt(view, dir)`(拡大中に中心を 1 目盛り = div ずつ上下。auto では何もしない。拡大を切ると shift も消え、目盛りを変えても shift は残る)・`voltRange(view, values, auto)`(中心 = (丸めた中心の目盛り + shift) × div)・`formatDiv(div, 's' | 'V')`。
  - 操作は `screens/labViewControls.ts` の `createLabViewControls(opts): { el, sync(), destroy() }`: 見出し行の「表示」`button.graph-view-btn[data-action=lab-view][aria-expanded]` → `openPopover`(host は `.screen.play`)に「時間」[−][＋][◀][▶](XY の間は押せない。[＋] の中心は再生の時刻、なければ窓の中心)・「電圧」[−][＋]・「全体に戻す」。グラフ本体の `wheel`(`passive: false`、ポインタの時刻を中心に。XY・ctrl+ホイールは無視)。
  - 電圧の行は [−] 値 [＋] [▲][▼](▲ は上の電圧を見る。auto のときは押せない)。`LabViewControlsOptions.puzzle: true` なら時間・周波数・縦軸・「細かく計算」の行とホイールを出さない。`blocked?()` が true の間は「表示」が `disabled`(開いていれば閉じる)。「カーソル」は `screens/labCursorButton.ts` の `createCursorButton(scope, geometry): { el, sync(noWave) }`(実験室と共通)。
  - [▲][▼] は `ui/holdRepeat.ts` の `holdRepeat(button, step)`(Pointer Events)で押している間動く(押した瞬間 1 目盛り、約 400 ms 後から約 90 ms ごと。キーボードの click は 1 回 1 目盛り)。
  - パズルの面(`puzzleView.ts` の `canViewPuzzle(stage)`: 実験室・単元・ブラックボックス・論理・キャリアを除く waveform / ripple / oscillation の面)は `screens/puzzleHeadButtons.ts` の `createPuzzleHeadButtons(opts): { el; scope; sync(); destroy() }` が見出し行に「表示」「カーソル」を出す。状態は `createLabScope` で面を開いている間だけ(セーブしない)。判定区間の拡大(`zoomToggle`)中は `blocked` で「表示」が押せず、拡大の状態は保つ。
- **XY 表示**: 測定点が 2 つ以上のとき、見出し行の「グラフの種類」のボタンで「XY」を選ぶと、`measureController` が `renderGraph` の代わりに `graphXy.ts` の `renderXyGraph(svg, input)`(同じ `GraphInput`)を呼び、横 = 1 つ目・縦 = 2 つ目の測定点の折れ線(`.g-out probe-0`)を描く。
- **単元の面の凡例**: `stage.lesson` で測定点が 2 つ以上のグラフは、凡例を `graphLessonLegend.ts` で描く(線種の見本 `styleSamples` と、測定点の項目 `g.g-legend-item` ボタン。入りきらなければ折り返す)。並べ方は DOM に触れない `layoutLegend`・`lessonLegendLayout`、行数は `legendTop(rows)`。出し隠しは play.ts の `viewScope`(実験室は `labScope`、単元の面は `createLabScope` を流用。セーブしない)。`graph.ts` の `hide(p)` は隠した測定点の目標・帯・出力・試し・`paths`・縦軸の範囲を除く。表示だけで判定には効かない。標準の凡例は `graphLegend.ts` の `standardLegendItems`。
- `graphLegend.ts` の `textWidth`(文字幅の見積もり)は `learnSymbolLayout.ts`・`learnCircuitPlace.ts`・`learnWavePlace.ts`・`graphLessonLegend.ts` も使う。
- **グラフの境界と全画面**(T212): `ui/labGraphLayout.ts`(純粋)の `LabGraphLayout { sideWidth; graphHeight }`(null = 既定)・`clampSideWidth(w, vw)`(320 px〜70%)・`clampGraphHeight(h, vh)`(220 px〜vh−160。vh が 560 未満なら最小 140、460 未満は 100)・`fitLabGraphLayout`・`parseLabGraphLayout`・`serializeLabGraphLayout`・キー `circuit-puzzle.labGraphLayout`(localStorage)。
  - `screens/labGraphFrame.ts` の `createLabGraphFrame({ screen, side, graph, graphBody, ensureOpen })`: 広い画面だけ見える `.lab-split-v`(`--side-width`)と `.lab-split-h`(`--lab-graph-h`)を作り、Pointer Events でドラッグ・ダブルクリックで既定へ・resize で収め直す。
  - `createLabGraphTools`(`screens/labGraphTools.ts`。labScope・refine・sweep・見出しのボタンを組む)は play.ts が呼ぶ。`labMode.ts` の `choiceRow` は `customMaker.ts`・`labSettingsSheet.ts` も使う。
  - 「⛶」`button[data-action=graph-full]`(`aria-pressed`)が `.graph-area.graph-full`(`position: fixed; inset: 0; z-index: 10`)と `.screen.graph-fullscreen` を付け外しする。全画面のとき `.popover`・`.board-banner` は z-index 12、シート・ダイアログは 20。Esc は window の capture で受け、ポップアップ・シート・ダイアログが開いていれば何もせず、なければ全画面をやめる。

#### 音

- **スピーカーの音**: グラフの見出し行の「🔊」(`button[data-action=lab-sound]`。`screens/labSoundButton.ts` の `createSoundButton(getMeasurement, toast)`: `{ el, sync(), stop() }`)。**盤にスピーカーがあり、測定したあとだけ**出る(`speakerSeries` が非 null のとき)。例外: 音の面の回路例を開いている間(`labExampleIsSound(save.lab.example)`)は、スピーカーがなければ OUT1 の電圧(`out1Series`)を鳴らす(`labSoundSeries(board, evaluation, outFallback)`。スピーカーが先。ボタンの title・トースト文言は「OUT1 の電圧を音にします」)。
  - 鳴らす値は `ui/speakerSound.ts` の純粋関数 `speakerSeries(board, evaluation): { times; values } | null`(盤の最初のスピーカーの 2 端子の電圧の差。節点は `testerReading` と同じ `pointNodes`)。
  - 押すと `ui/soundBuffer.ts` の `toSoundSamples(times, values, sampleRate, minSeconds = 1, fullScaleV?): Float32Array`(平均を引き、最大の絶対値 0.8 にそろえ、実時間に線形補間で並べ、minSeconds 以上になるまで丸ごとくり返し(`soundRepeats(duration, minSeconds)` 回。最後の回を途中で切らない)、最初と最後の 5 ms はランプ)を `AudioContext` で音量 0.3 で鳴らす。鳴っている間は「■」で止められる。最初に 1 回だけバナーで説明。
  - 「CSV」と合わせて `screens/labHeadButtons.ts` の `createLabHeadButtons(getMeasurement, getName, toast, viewOptions): { el, sync(), syncView(), destroy() }` が play.ts に渡す(「表示」ボタンも持つ)。
- **音の面**(`sound: true`。`showsAmpSound(stage)`): 遊ぶ画面のグラフの見出し行に `screens/ampSoundButtons.ts` の `createAmpSoundButtons(stage, getMeasurement, toast): { el; sync(); stop() }` の「🔊 入力」(`amp-sound-input`。`inputSource` のある面だけ。いつでも。`showsInputSound(stage)`。波は `inputWave`)・「🔊 目標」(`[data-action=amp-sound-target]`。いつでも。`getReferenceWave(stage)`)と「🔊 出力」(`amp-sound-output`。測定のあとだけ。`ampSoundShown(kind, measurement)`。測定点 1。stale でも前の測定の音)を出す。
  - 鳴らす元は `ampSoundWave(stage, kind, measurement): { times; values } | null`。判定に fromS があれば `soundWindow(wave, fromS)` で fromS 以降だけをくり返す(T219。落ち着く前の波をくり返すとつなぎ目でプツプツ鳴るため)。fromS のない面は全体のまま。キャリアのある面(`dtS <= 1e-6`)は、窓で切る前に生のステップの値へ 0.2 ms の移動平均(`ui/soundSmooth.ts` の `movingAverage`。中心をそろえ、両端は窓を縮める)をかけて電波の揺れ(5 kHz の倍数)を除く(T223)。グラフ・判定は生の値のまま。判定が `oscillation` の面は、`soundWindow` のあとさらに `ui/wholePeriods.ts` の `wholePeriods(wave)` で整数個の周期に切る(中間を下から上へ横切る最初のステップから最後の 1 つ前まで。横切り 2 回未満はそのまま。目標・出力の両方)。音の大きさは `ampSoundScaleV(stage)` = `max(stage.soundScaleV ?? AMP_FULL_SCALE_V(2.5 V), 入力の |値| の最大)` を最大 0.8 にする(入力・目標・出力で同じ物差し)。最初のバナーは N = durationS − fromS として、くり返しが 4 回以下なら「N 秒の波を M 回くり返す」、それより多ければ「N 秒の波をくり返して約 1 秒」。

### 8.15 学ぶ

#### 状態・画面

- 状態(`state.ts`): `ScreenId` に `'learn'`。`AppState.learn: LearnState | null`(`{ lessonId: string | null; card; done: number[] }`。`lessonId` が null なら一覧、`card === cards.length` ならまとめ)。
  - `gotoLearn(store, lessonId = null, focusChapter?, returnStage?)`(`play` を捨てて最初のカードから。単元を開くときだけ `returnStage` を `LearnState.returnStage?: number`(ヒントから来た元の面)に覚える。カード・単元の面の行き来では保ち、一覧へ行くと消える。一覧へ行くときは `LearnState.focus?: LearnFocus`(`{ chapter } | { lesson }`)に、`focusChapter` があればその章、単元から戻るなら直前の `lessonId` を入れる。一覧が使ったら `clearLearnFocus`)・`setLearnCard`・`markCardDone`(重ならない)・`finishLesson(store): number`(`applyLearned` で記録して増えたコインを返す。2 回目からは 0)。`gotoStageSelect` は `learn` を null にする。`returnToStage(store)`(`gotoStage(store, returnStage)` で元の面を開き直し、`learn` を null に。`returnStage` がなければ一覧へ)。
- `app.ts` の `screenKey` は `learn:<lessonId ?? 'list'>`(カードの移動では作り直さない)。`screens/homeTabs.ts` の `homeTabs(store, 'puzzle' | 'learn')` → `nav.home-tabs`。`screens/learnLesson.ts` の `mountLesson`(`.learn-progress`・`.learn-body`・`.learn-nav`・`.learn-summary`・`button.learn-stage`)。
- `screens/learn.ts`: `mountLearn`(一覧の画面 `.learn-screen.learn-list-screen` > `div.stage-body` > 章の目次 + `.learn-list` > `section.learn-chapter` > `h2.learn-chapter-head#learn-chapter-N`(題「第 N 章 題 ✓」と `chapterCountText`)・`.learn-chapter-lead`・`div.learn-chapter-body` > `button.learn-lesson[data-lesson-id]`(修了で `.learned`・`.learn-check`))。章はいつも全部見せる(折りたたみなし)。
  - 章の目次は `createSectionNav`(8.11。`aria-label="章の目次"`)。項目は純粋な `ui/chapterNav.ts` の `chapterNavItems(save, chapters)`(`sub` は「単元 N」、`got` は `learnedCount`、`locked` はいつも false)、数と合計は `learnedText`(「修了 12 / 60」)。
  - 来たときの位置: `learn.focus` が `{ chapter }` なら `jump`(見出しを上に)、`{ lesson }` ならその行を `scrollIntoView({ block: 'center' })` してその章を `pin`。なければ一番上。
  - 幅: 一覧は `#app:has(> .learn-list-screen)` で 1100 px(パズルの一覧と同じ)、単元の画面は `.learn-screen` の 720 px。900 px 以上では `.learn-chapter-body` を `repeat(auto-fill, minmax(320px, 1fr))` の 2 列に。`worldLearnTarget(chapters, save)` はワールドの見出しの「学ぶ」の送り先。
- `screens/learnCards.ts`: `renderCard(card, { done, onDone })`(text・choice・number・tweak・build。figure は text・choice・number の先頭に出す)。`screens/learnModel.ts`: 純粋な `counterText`・`progressRatio`・`canAdvance`・`answerText`・`chapterCountText`。
- `screens/learnText.ts` の `inline(text): Node[]`・`blockEl(block)`(`p`・`div.learn-formula`・`div.learn-point`・`div.learn-warn`)。`src/learn/` の `illust.ts`・`figure.ts`・`richText.ts`・`validate.ts`。
- 「動かす」: `screens/learnTweak.ts` の `tweak(card, ctx)`(`.learn-tweak-options` > `.learn-tweak-option[aria-pressed]`、`.learn-readings`(`.hot`・`.burned`)・`.learn-heat` の札(盤のどの部品でも熱い・焼けたを出す)。選択肢ごとに盤・読み値をメモ化。2 つ試すと済み)。純粋な `screens/learnTweakModel.ts`: `tweakDone`・`heatBadge`・`readingLine`。
- 「組む」と単元の面(`state.ts`): `gotoLessonStage(store, stageId)`(`setDynamicStage(getLessonStage(id))` → `gotoStage`。`gotoStage` は `learn` を引き継ぐ)・`returnToLesson(store, solved)`(`screen: 'learn'`・`play: null`、solved なら `learn.card` を `done` に足す。`learn` が null なら `gotoLearn(store)`)。`saveBoardNow` は単元の面(`isLessonStageId`)を保存しない。
  - `screens/learnBuild.ts` の `build(card, ctx)`(問い・固定部品だけの図・`button.learn-build`「盤で組む」。済みなら `.learn-build-done` と `button.learn-build-again`)。`CardContext.onBuild(stageId)` を `learnLesson.ts` が `gotoLessonStage` につなぐ。
- パズルからのつなぎ: `stageSelect.ts` の `learnButton(chapterId, title, store)`(`chaptersForWorld(world.id)` がある見出しに `button.stage-world-learn`。`gotoLearn(store, null, chapterId)` で一覧のその章の見出しへ)。`screens/hintLessons.ts` の `hintLessons(store, stageId, beforeLeave)`(`lessonsForStage` があり単元の面でなければ `.hint-lessons` に `button.hint-lesson`。押すと `beforeLeave`(play.ts が `saveBoardNow`)→ `gotoLearn(store, id, undefined, stageId)`)。`returnStage` があると単元の画面の「←」は `aria-label="パズルへ戻る"` で `returnToStage`、まとめの `.learn-summary-nav` は「次の単元へ」(`returnStage` を引き継ぐ)・`button.learn-return-stage`「パズルに戻る」・「一覧へ」(折り返し可)。play.ts のヒントのシートが `hintBody` の下に足す。

#### 遊ぶ画面の単元の面(`stage.lesson`)

- ヘッダーの題は「練習: <title>」、戻るは `aria-label="単元へ戻る"` で `returnToLesson(store, false)`、コインは押せない表示(ショップへ行かない)。ヒントは面の `hints`。
- トレイは `isInventoryFree` で `allowedValues` と上限だけ(手持ち不足・買う導線は出ない)。
- 合格(測定・箱の「答える」)しても結果シートは出さない。`screens/lessonPassBanner.ts` の `completeLessonPass(store, show)`(今のカードを `markCardDone` で済みにして帯を出す)・`showLessonPassBanner({ stage, screen, onReference, onReturn })`(`.goal` の直後に `.lesson-pass`(`role=status`)を 1 つだけ挿す。「想定解を見る」(`showReference` の `backLabel: '盤にもどる'`)・「単元にもどる」)。帯は盤を開いている間残る。`createClearHandler`(`playPass.ts`)の `lesson` 分岐から呼ぶ。
- 結果シートを出す経路(`ResultOptions.onShop` は省略可。省くとボタンなし): 「次へ」が「単元にもどる」(`returnToLesson(store, true)`)、次の面の予告・締めの一言・コインの行・「ショップへ」は出さない。
- 合格の記録は `screens/playPassModel.ts` の純粋な `recordClear(save, stage, stars, measured)`(試し・単元の面は記録しない、自作は星だけ、ほかは `applyClear`)。

#### 書式・図

- `ui/staticBoard.ts` の `staticBoardSvg(stage, board, label)`(操作できない図。`createReferenceSvg` もこれを使い `reference-svg` クラスを足す)。`screens/learnFigure.ts` の `figureEl(figure)`(`.learn-figure`)が circuit・wave・levels・illust・table・symbol を出す。`fixed` は `withStageFixtures(stage, EMPTY_BOARD)`、`reference` は想定解。
- `learn/types.ts` の `LessonFigure`(図の型の和。`validate.ts`・`chapters.ts`・`learnFigure.ts` が使う)。`learn/figure.ts` の `figureBoard(stage, fig)`(図の盤面。`learnCircuit.ts`・`wave.ts` も使う)・`editParts`(`tweak.ts` も使う)。`learn/richText.ts` の `parseInline`(`learnText.ts` が使う)・`hasPairedEmphasis`(`validate.ts` が使う)。`learn/validateSymbol.ts` の `symbolFigure`(`validate.ts` が呼ぶ)。`learn/tweak.ts` の `tweakReadings`(`learnTweak.ts` が使う)。

**回路の図**(circuit)

- `src/learn/figure.ts`: `figureNeedsEvaluation(fig)`(readings・currents・potential・flow のどれか)・`figureEvaluation(stage, fig)`(`evaluateBoard`。図ごとに WeakMap でメモ化)・`figureReadings(stage, board, evaluation, atS?): FigureReading[]`(`{ label; text; anchor: { part } | { marker } }`。面の probes の最後の時刻の値。`atS` があれば `nearestStepIndex` のステップの値)。`currentText`・`voltageText` もここ(tweak.ts から再 export)。`CircuitFigure.atS?`(0〜durationS)は readings・currents・potential・flow と一緒にだけ。
- `ui/learnCircuit.ts` の `circuitFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-circuit` に SVG・置けなかった札の行 `.fig-rest`・凡例 `.fig-legend`・`figcaption`)と `lessonBoardSvg(stage, board, label?) → { svg; content; font }`(「動かす」カードも使う。`.fig-svg`、`contentBounds(…, 0.6, 4)`、`--fig-font`・`--fig-ratio`)。数値を重ねる図で issues があれば Error。
- 純粋な置き場所 `ui/learnCircuitPlace.ts`: `placeNotes(board, markers, notes, visible, bounds, font, taken?) → { placed; rest }`(吹き出し → 札 → 電流の札の順。`placeCalloutScored` に `bodyRect`・`scaledLabelRects`・`scaledMarkerRect` を足して避ける。引き出し線が配線・部品を横切る候補は後回し `leaderCrosses`)・`figureViewBox`・`anchorPin`・`noteWidth`・`markerScale`。範囲の中に横切らない場所がなければ、範囲を左右に `WIDE_EXTRA_X`(150 px)広げて探し直す。文字の大きさは `learnFigFont.ts` の `figureFont(view, box?)`(スマホ幅 325×300 px で 12.5 px 以上に見える 16〜22。広い図は 9.5 px に届くまで 22 を超える)。

**高さの図**(levels)と挿し絵

- 配置は純粋な `learn/levels.ts`: `levelsLayout(fig): LevelsLayout`(viewBox 320×220、`floorY`=184、`steps: LevelStep[]`(`x0`〜`x1`・`y`・`label`・`value`・`fraction`)、`links: LevelLink[]`(`arrow` 'down'/'up'/'flat'・`lines`・`textX`・`textY`・`anchor`))・`levelsLabel(fig)`(読み上げ)・`formatLevel`・`wrapEm`。文字は、下がる = 点線の右、上がる = 左、同じ高さ = 段の値の上の真ん中に置き、空き(全角 3 文字以上)を超えたときだけ折る。
- 素子: `LevelsFigure.parts?: (LevelPart | '')[]`(`LevelPart` = battery・resistor・diode・led・zener・box。`validate` が検証)。`learn/levelsParts.ts` の `placePart(type, x1, y1, y2): PlacedPart | null`(縦の線の真ん中。入らなければ null。高い側が上)。`LevelLink.part` があれば `textX` は記号の幅のぶん外へずれる。描くのは `ui/learnLevelsParts.ts` の `linkEls(link)`(素子ありは `.lv-wire` の実線 + `symbolShapes`、なしは点線 `.lv-link`)。
- 挿し絵: `ui/learnIllust.ts` の `illustFigureEl(fig)`(`figure.learn-figure.learn-illust` > `div.learn-illust-art`(最大 480 px)> `illustSvg` の SVG に `role="img"`・`aria-label`=alt)。色クラス `il-f-*`・`il-s-*` は `styles/learnIllust.css`、`--il-water`・`--il-flow`・`--il-burnt` は `base.css`。

**回路記号の図・表**

- 記号の図: `types.ts` の `SymbolFigure { kind: 'symbol'; items: SymbolItem[] /* 1〜4 */; caption? }`・`SymbolItem { part? | ground? | alt?(ちょうど 1 つ); label; wave?; closed?; pins? }`。検証は `learn/validateSymbol.ts`、描画は `ui/learnSymbol.ts`(`symbolFigureEl`)、配置の純粋な所は `ui/learnSymbolLayout.ts`(`pinLabels`・`tileBox`・`symbolScale`・`symbolFont`)。CSS は `styles/learnSymbol.css`。
- 表: `types.ts` の `TableData { head; rows; inputs?; hl?; caption? }`(`LessonBlock` の `{ kind: 'table' }` と `TableFigure`)。検証は `learn/validateTable.ts` の `tableOf`・`tableData`。描画は `ui/learnTable.ts` の `tableEl(t)`(`table.learn-table`。'1' は `td.bit-1`・'0' は `td.bit-0`、inputs の右に `.learn-table-split`、hl の行に `tr.hl`)・`tableFigureEl`・`tableBlockEl`。CSS は `styles/learnTable.css`。
- `WaveFigure.probes` は面の測定点か印(`markers`)の label(両方にあれば測定点)。`wave.ts` の `lineOf` が印なら `ev.pointNodes` の節点の電圧を `kind: 'voltage'` の線にする。# アーキテクチャ 8 節 UI: 実験室・学ぶ(8.14・8.15)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

### 8.14 実験室

#### 入口・状態・play 画面

- 入口: パズル・学ぶの一覧のヘッダー(`homeHeader`)の `button[data-action="open-lab"]`「🔬 実験室」(`aria-label="実験室"`。幅 559 px 以下は「🔬」だけ)。いつでも開ける。押すと `gotoStage(store, LAB_STAGE_ID)`。
  - 実験室の「←」は `gotoHome`(開いたときのホームのタブへ)。設定・回路のファイル・問題にする・試しから戻るの入り直しは `reenterStage(store, id)`(`home` を変えない)。
- `state.ts`: `gotoStage` は実験室のとき `save.lab.board` を `migrateLabBoard(board, save.lab.source)` と `fitLabBoard` に通して復元し(手持ちには合わせない)、保存がなければ `labInitialBoard()` で始める。`saveBoardNow` は `stageId === LAB_STAGE_ID` なら `saveLabBoard`。`replaceBoard(store, board)` は履歴に積まず今の盤面を差し替える。
- `play.ts` は `stage.lab` で分ける: ヘッダーは「実験室」・「ヒント」・コストの目安なし。
  - 信号源は盤の部品で、選ぶとツールバーに「設定」(`data-action="source"`。`InteractionOptions.onSourceSettings(partId)`)。`screens/sourceSheet.ts` の `openSourceSheet(host, store, partId)` が `screens/labMode.ts` の `openLabSource(host, current, onPick)`(波の形・大きさ・速さ。`.lab-chip` の `aria-pressed`)を開き、選ぶたびに `setPartParams`。開いている間の変更は履歴 1 件にまとめる(最初の変更で `pushBoard`、あとは `replaceBoard`)。 「AM」の行(なし / 声 100・150・200 Hz。深さは `LAB_MOD_DEPTH` = 0.5 固定。雑音・はじいた音のときは隠す)。波の形に「はじいた音」(`pluck`。t = 0 に 1 回はじく。補足の一文を出し、選ぶと mod を外す)と、足す波があるときの「足す波の AM」の行(T218。`withMod`・`withExtraMod`・`LAB_MOD_HZS` は `stages/lab.ts`)。
  - トレイ: 種類は `labUnlockedTypes()`(電池・実験室だけの種類・置けるすべて。`trayTypes`)、値は候補のすべて(`trayItems`)・買うは出さない・置く値は最後に使った値 → ★ → 既定(`defaultPlaceKey`)。置いたあと値のある部品は、パズルと同じ「★ お気に入り」「すべて」のタブ(格子は `lab`: コンデンサは 1 nF〜)。実験室だけの値には ★ を付けられない。交換のチップは `SwapChoice` の `swap`。
  - ショップは実験室から来たとき盤の品物を売れなくしない(`sellableOf`)。
  - `screens/playHistory.ts` の `attachHistoryButtons` は元に戻す・やり直す・全消去。
- 実験室は合格にしない: `measureController` は `onPass` なし・結果シート・星・コインなし。`measureTrend`・`measureHints` は null。

#### 設定・盤の大きさ・回路のシート

- 盤の大きさ(小 15×13・中 21×15・大 27×19): `labSettingsSheet.ts` の `applyLabResize(store, current, to): string | null` が `stages/labResize.ts` の `resizeLabBoard(board, from, to): { board } | { error }`(純粋)を呼ぶ。
  - 下端をそろえて部品・配線・`markerMoves` を dy = to.rows − from.rows だけずらす。盤の外・レールの行に出るもの、動かしていない OUT の新しい位置(x = cols − 3)にある部品は error。最後に `validateBoard`。
  - 成功なら盤面と設定を保存して `gotoStage` で入り直す(履歴は初期化)。失敗なら理由を `.lab-error` に出して何も変えない。
- 一覧にない値: 設定のシートの観測時間(`LAB_DURATIONS`)と信号源の設定の大きさ・速さ・AM・足す波(`LAB_AMPLITUDES`・`LAB_HZS`・`LAB_MOD_HZS`)は、いまの値が一覧になければ `withCurrentValue` でその値も項目に足し、選ばれた状態で出す(一覧から選び直せば一覧の値)。観測時間を選び直すと `LabSettings.dtS` は外す。
- 回路のシート: 「📁 回路」→ `openLabFiles`(詳しくは docs/decisions-log.md の「名前を付けて保存」)。
  - 「ファイルに書き出す」(`<名前>.circuit.json`。`ui/download.ts` の `downloadText`・`safeFileName`)と「ファイルから読む」(`input[type=file]`)。`game/labFile.ts` の `parseLabFile` で検証し、エラーは `.lab-error` に「読み込めません: 理由」と出して何も変えない。成功なら `importLabFile` で今の盤面を「(自動退避) 日時」で slots に退避し、ファイルの回路を(名前が重なれば「 (2)」を付けて)開いて入り直す。
  - 末尾の「📚 回路例を開く」(`button[data-action=lab-examples-open]`)は回路例の画面へ(下の「回路例」)。
  - 「📝 問題にする」(`button[data-action=lab-make]`)は下の「問題を作る画面」へ。
- CSV: グラフの見出し行の「CSV」(`.graph-csv`、`screens/labCsvButton.ts` の `createCsvButton`。実験室だけ・測定したあとだけ。`MeasureController.last()` の測定)→ `<名前>-wave.csv`(`ui/waveCsv.ts` の `waveCsv`)。

#### 回路例

- 入口: 実験室のヘッダーの `button[data-action=lab-examples]`「📚 回路例」(狭い画面は「📚」だけ。設定・回路のボタンも同じく狭いとアイコンだけ)と、回路のシートの「📚 回路例を開く」。`state.ts` の `gotoLabExamples(store)`(盤を保存して `screen: 'labExamples'`)・`leaveLabExamples(store)`(実験室へ。`home` は変えない)。
- 並びのモデル(純粋。`game/labExamples.ts`): `labExampleGroups(save): LabExampleGroup[]`(見本 id 0 → ワールド。項目 `LabExampleItem { key; kind; stageId?; worldId; no; name; open; sound; note? }`。鍵は `sampleKey(title)` = `sample:<題>`・`stageKey(id)` = `stage:<id>`。開けるのは見本と、クリア済みか全開放の面。名前はクリア済みなら `circuitName`、まだなら面の題名)・`labExampleFile(key): LabFile | null`(毎回新しく作る。面は `stageExampleFile`)・`labExampleParts(key)`/`partTypesOfBoard(board)`(電池・信号源・電流計・スピーカーを除き `PART_TYPES` の順)・`partChips(types, max = 4)`・`isLabExampleKey`・`canOpenExample(save, key)`。
- 開く・戻す(純粋): `openLabExample(save, key, now)`(盤が初めのままでなければ「(自動退避) 日時」で退避し、回路例を新しい名前で開いて `LabSave.example` に鍵を持つ)・`resetLabExample(save, key)`(盤と設定を最初の形に。名前・保存した回路はそのまま)・`labHasWork(save)`(開くと置き換わる盤か。部品があり、初めの盤ではない。キーの順は見ない)・`labExampleBarText(save, board)`(札の文。鍵がなく盤が空なら null)。
- 画面(`screens/labExamples.ts` の `mountLabExamples`。`.screen.stage-select.lab-examples`): ヘッダー「← 回路例」(`[data-action=lab-examples-back]`)・目次(`createSectionNav`。見本は id 0・番号の欄「見」。数は「開ける n / m」。`labExampleNavItems`)・欄は見本 → ワールド(`h2.stage-world-head#lab-ex-world-N`)。カード `button.stage-card.lab-ex-card[data-example-key]`: 面番号(見本は「見本」)・名前・小さな図(面は `thumbOf`。見本は見どころの文)・部品(`.lab-ex-parts`。4 つ + 「ほか n」。開けるカードだけ)・音の面は ♪(`.lab-ex-sound`)。開けない面は薄く、錠前と「面 N をクリアすると並びます」で押せない。押すと、`labHasWork` なら `confirmDialog`「今の盤面は置き換わります(保存した回路は残ります)」を出してから開き、実験室へ戻る(`pickLabExample`)。
- 探す・絞る(`game/labExamplesFilter.ts`・純粋): `ExampleQuery` = { text, parts: PartType[], sound }。`filterExamples(items, query)`(text は名前・開けるカードは面の題名・画面の面番号「30」「面 30」(番号は前方一致)に部分一致。NFKC・小文字・空白除去。parts は全部使う回路だけ。sound は音の面だけ。開けない面も対象)・`filterGroups(groups, query)`(0 件の欄は出さない)・`usedPartTypes(groups)`(チップに出す種類)・`NO_QUERY`・`isFiltering`。絞り込みの状態はセーブしない。
- お気に入り・最近(`game/labExamplePins.ts`・純粋): `toggleFavorite(save, key)`・`pushRecent(save, key)`(`openLabExample` が呼ぶ。5 つまで)・`pinnedGroups(groups, save)`(欄 id −1「お気に入り」・−2「最近開いた」。空は出さず、知らない鍵は飛ばす)・`cleanKeyList`。
- 画面の追加(`screens/labExamplesFilterBar.ts` の `createFilterBar(types, onChange)`): 目次の下に `input.lab-ex-search[type=search]`(欄は作り直さない。説明・探す欄は一覧の箱 `.stage-worlds` の中にあり、スクロールで流れて目次だけが残る。描き直す欄は `.lab-ex-sections`)と `.lab-ex-chip` の行(「♪ 音」`[data-chip=sound]`・「部品で絞る ▾」`[data-action=lab-ex-parts-toggle]`(`aria-expanded`。選んだ数を「(2)」で出す。開閉はセーブしない)・「絞り込みを消す」。部品のチップ `[data-chip="part:<type>"]`(`aria-pressed`)は開いたときの次の行)・(`[data-action=lab-ex-clear]`。絞っていないときは隠す)。0 件は `.lab-ex-empty`「合う回路例がありません」。先頭の「お気に入り」「最近開いた」の欄(見出し `#lab-ex-pin-N`。目次には出さない)も絞り込みに従う。開けるカードの右上に ★(`button.lab-ex-star[data-star-key]`。`aria-pressed`・`aria-label`)。
- 札(`screens/labExampleBar.ts` の `createLabExampleBar(store, host)`。`play-main` の先頭に `.lab-example-bar[data-role=lab-example-bar]`): 「回路例: 面 39 …」と「↺ 元に戻す」(`[data-action=lab-example-reset]`。確かめてから `resetLabExample` して入り直す)。出るのは `LabSave.example` があり盤に部品があるとき。
- `LabSave.example?: string`(`progress.ts`)は、`saveLabSettings` で観測時間・盤の大きさが変わる、`saveLabBoard` で盤が空になる、`openLabSlot`・`newLabCircuit`(ファイル・URL・保存した回路・回路例を開く)で外れる。部品の移動・値の変更・熱雑音では外れない。`save.ts` は `isLabExampleKey` を通る鍵だけ読み、古いセーブ(なし)はそのまま読む。

#### 問題を作る画面

- `ui/customDraftStore.ts` の `startDraft(settings, board)` を呼んで実験室を入り直す。`currentDraft()` が非 null の実験室では play.ts が `screens/customMaker.ts` の `mountCustomMaker` を重ねる(`.play.making`)。下書きは画面の外(モジュール変数)にあり、セーブしない。
- 盤の上に `.maker-capture`(盤の操作を止め、タップした部品を `toggleRemoved` で外す・残すに切り替える。外す部品は `.maker-out` で薄く + ×)、上端のバナー、グラフとトレイは隠す。下(広い画面は右の列)の `.maker-overlay` のパネルに題・目標の文・作り方・同じ種類・合格の幅・判定の始まり・ヒント 3 行と「やめる / 試しに遊ぶ / 保存」。
- 純粋ロジックは `stages/customDraft.ts`(`CustomDraft`・`newDraft`・`defaultRemoved`・`toggleRemoved`・`defaultGoal`・`probeLabels`・`stageFromDraft`・`CUSTOM_TITLE_MAX` 20・`CUSTOM_PREVIEW_ID` 999)。
- 「試しに遊ぶ」は面を id 999 で `setDynamicStage` して遊ぶ(`saveBoardNow` は 999 を保存しない。クリアしても記録・コインなしで、結果シートのボタンは「問題を作る画面へ」。ヘッダーの「←」も `reenterLab` で作る状態の実験室へ)。「保存」は `addCustomStage`。

#### グラフの測定点・表示

- グラフ(`graph.ts`): `stage.lab` では目標・帯・判定区間・「目標」の凡例を描かず、縦軸の基準は `labBaseRange(board)`(信号源の振れと 9 V)。出力・試しの線は列ごとの最小・最大の帯(8.5)。`labCoarseNote` は measureController が `GraphInput.note` に渡す。見出し行は `labParts.ts` の `labHeadParts`(測定点ごとに「OUT1 −4.24〜4.59 V」。ショートは「ショート」)。
- **測定点の足す・消す**: 最大 3 つ(OUT1〜OUT3)・最小 1 つ。名前は `Evaluation.probeLabels`(消した測定点を除く)、線の色・線種は残っている測定点の並びの順(`probe-0`〜`probe-2`。3 本目は `--out-3` の一点鎖線)。凡例は測定点ごとに 1 項目(`graphLegend.ts` の `probeLegendItem`・`appendLegend`)。
  - 操作は `board/probeEdit.ts` の `createProbeEdit(ctx, flash)`(`InteractionCtx.probeArmed`・`selectedMarker`)。盤の道具の行(`.board-tools.lab-tools`)の「＋ 測定点」(`.board-probe`、`aria-pressed`・足せないときは `disabled`。`interaction.setProbeArmed`・`isProbeArmed`・`canAddProbe`)を押すと「置く」状態になり、盤のタップで `markerAddCheck`(履歴 1 件。置けなければ理由を flash)。
  - 測定点のタグのタップで選び(`.marker-sel`)、そばのツールバー(`ToolbarTarget` の `kind: 'marker'`)に「削除」だけ(最後の 1 つは `disabled`)。Delete・Backspace でも消せる、Esc で外す。タグのドラッグで動かす(OUT は 3 つとも動かせる)。
- **電流のグラフ**: `ui/graphProbes.ts`(純粋)の `graphProbes({ stage, measured, live, view, toggles }): { out; live; mixed; unit(side) }`。`out`・`live` は線の並びごとの `ProbeSet { desc: { kind; label }[]; hidden(p); side(p); current(p) }`。
  - パズルの面・単元の面は `stage.probes` から、実験室・ブラックボックス(`measuresOnly`)は測った評価の `probes`/`probeLabels` から(電圧 → 電流計)。`renderGraph` はこれで軸(電流は右の mA)と出し隠しを決める。
  - 右の軸は右の測定点を 1 つでも出しているときだけ、色は出している右の 1 本目。右の余白(32 px)と凡例の右端は、実験室ではいつも取る(枠の幅・凡例の折り返しが変わらない)。
  - `LabGraphView.hiddenCurrents: readonly string[]`(隠している電流計の名前。既定は空)・`isProbeHidden(view, p, current?)`・`toggleCurrent(view, name)`。`LabScope.toggle(p, current?)`・`GraphInput.onToggleProbe(p, current?)`・`MeasureControllerOptions.onToggleProbe(p, current?)`(実験室の電流だけ名前を渡す)。`measureController` の `labViewKey` に `hiddenCurrents` を入れる。
- **表示の状態**: `ui/labView.ts` の `LabGraphView { hidden; hiddenCurrents; time; volt: { div; shift } | null; cursors; mode; freqAxis; vAxis }`・`DEFAULT_LAB_VIEW`・`toggleHidden(view, p)`・`isHidden`・`visibleItems(items, view)`(純粋)。
  - 持ち主は `screens/labScope.ts` の `createLabScope(onChange, durationS): { get, set, toggle, follow(t) }`(play.ts が実験室・単元の面・パズルの面(`puzzleView.ts` の `canViewPuzzle`)で作り、`MeasureControllerOptions.labView`・`onToggleProbe` に渡す。型は `screens/measureTypes.ts`)。観測時間を変えると画面ごと作り直すので表示の状態は初期値に戻る(盤の編集では保つ)。
- **水平カーソル**: `LabGraphView.cursors`(0〜2 本、電圧 [V])。`labView.ts` の `cycleCursors(view, range)`(0→1→2→0 本)・`moveCursor(view, i, v)`・`cursorReadout(cursors)`(「A 2.50 V B −1.20 V ΔV 3.70 V」)・`voltToY`/`yToVolt`。
  - `GraphGeometry.yAt(v)`・`vAt(y)` が縦軸の写像。層は `graphHCursor.ts` の `createGraphHCursor(svg, { onMove }): { show(geometry, values); hide() }`(`.g-hcursor` の破線・取っ手 `.g-hcursor-handle`(`role=slider`、↑↓ で範囲の 1/100)・`.g-hcursor-hit`・`.g-hcursor-readout`。範囲の外の電圧は取っ手を端に寄せて ▲▼)。
- **拡大**: 純粋な `labView.ts` の `TIME_DIVS`(1-2-5、10 µs〜5 s)・`VOLT_DIVS`(1 mV〜5 V)・`TIME_GRID` 10・`VOLT_GRID` 8・`selectableTimeDivs(durationS)`・`timeWindow(view, durationS): { t0; t1 }`(graphRange の同名関数とは別物で、graph.ts は `labTimeWindow` として import)・`zoomTime(view, dir, durationS, at)`・`panTime`・`followTime(view, t, durationS)`・`zoomVolt(view, dir, autoSpan)`・`shiftVolt(view, dir)`(拡大中に中心を 1 目盛り = div ずつ上下。auto では何もしない。拡大を切ると shift も消え、目盛りを変えても shift は残る)・`voltRange(view, values, auto)`(中心 = (丸めた中心の目盛り + shift) × div)・`formatDiv(div, 's' | 'V')`。
  - 操作は `screens/labViewControls.ts` の `createLabViewControls(opts): { el, sync(), destroy() }`: 見出し行の「表示」`button.graph-view-btn[data-action=lab-view][aria-expanded]` → `openPopover`(host は `.screen.play`)に「時間」[−][＋][◀][▶](XY の間は押せない。[＋] の中心は再生の時刻、なければ窓の中心)・「電圧」[−][＋]・「全体に戻す」。グラフ本体の `wheel`(`passive: false`、ポインタの時刻を中心に。XY・ctrl+ホイールは無視)。
- **XY 表示**: 測定点が 2 つ以上のとき、見出し行の「グラフの種類」のボタンで「XY」を選ぶと、`measureController` が `renderGraph` の代わりに `graphXy.ts` の `renderXyGraph(svg, input)`(同じ `GraphInput`)を呼び、横 = 1 つ目・縦 = 2 つ目の測定点の折れ線(`.g-out probe-0`)を描く。
- **単元の面の凡例**: `stage.lesson` で測定点が 2 つ以上のグラフは、凡例を `graphLessonLegend.ts` で描く(線種の見本 `styleSamples` と、測定点の項目 `g.g-legend-item` ボタン。入りきらなければ折り返す)。並べ方は DOM に触れない `layoutLegend`・`lessonLegendLayout`、行数は `legendTop(rows)`。出し隠しは play.ts の `viewScope`(実験室は `labScope`、単元の面は `createLabScope` を流用。セーブしない)。`graph.ts` の `hide(p)` は隠した測定点の目標・帯・出力・試し・`paths`・縦軸の範囲を除く。表示だけで判定には効かない。標準の凡例は `graphLegend.ts` の `standardLegendItems`。
- `graphLegend.ts` の `textWidth`(文字幅の見積もり)は `learnSymbolLayout.ts`・`learnCircuitPlace.ts`・`learnWavePlace.ts`・`graphLessonLegend.ts` も使う。
- **グラフの境界と全画面**(T212): `ui/labGraphLayout.ts`(純粋)の `LabGraphLayout { sideWidth; graphHeight }`(null = 既定)・`clampSideWidth(w, vw)`(320 px〜70%)・`clampGraphHeight(h, vh)`(220 px〜vh−160。vh が 560 未満なら最小 140、460 未満は 100)・`fitLabGraphLayout`・`parseLabGraphLayout`・`serializeLabGraphLayout`・キー `circuit-puzzle.labGraphLayout`(localStorage)。
  - `screens/labGraphFrame.ts` の `createLabGraphFrame({ screen, side, graph, graphBody, ensureOpen })`: 広い画面だけ見える `.lab-split-v`(`--side-width`)と `.lab-split-h`(`--lab-graph-h`)を作り、Pointer Events でドラッグ・ダブルクリックで既定へ・resize で収め直す。
  - `createLabGraphTools`(`screens/labGraphTools.ts`。labScope・refine・sweep・見出しのボタンを組む)は play.ts が呼ぶ。`labMode.ts` の `choiceRow` は `customMaker.ts`・`labSettingsSheet.ts` も使う。
  - 「⛶」`button[data-action=graph-full]`(`aria-pressed`)が `.graph-area.graph-full`(`position: fixed; inset: 0; z-index: 10`)と `.screen.graph-fullscreen` を付け外しする。全画面のとき `.popover`・`.board-banner` は z-index 12、シート・ダイアログは 20。Esc は window の capture で受け、ポップアップ・シート・ダイアログが開いていれば何もせず、なければ全画面をやめる。

#### 音

- **スピーカーの音**: グラフの見出し行の「🔊」(`button[data-action=lab-sound]`。`screens/labSoundButton.ts` の `createSoundButton(getMeasurement, toast)`: `{ el, sync(), stop() }`)。**盤にスピーカーがあり、測定したあとだけ**出る(`speakerSeries` が非 null のとき)。例外: 音の面の回路例を開いている間(`labExampleIsSound(save.lab.example)`)は、スピーカーがなければ OUT1 の電圧(`out1Series`)を鳴らす(`labSoundSeries(board, evaluation, outFallback)`。スピーカーが先。ボタンの title・トースト文言は「OUT1 の電圧を音にします」)。
  - 鳴らす値は `ui/speakerSound.ts` の純粋関数 `speakerSeries(board, evaluation): { times; values } | null`(盤の最初のスピーカーの 2 端子の電圧の差。節点は `testerReading` と同じ `pointNodes`)。
  - 押すと `ui/soundBuffer.ts` の `toSoundSamples(times, values, sampleRate, minSeconds = 1, fullScaleV?): Float32Array`(平均を引き、最大の絶対値 0.8 にそろえ、実時間に線形補間で並べ、minSeconds 以上になるまで丸ごとくり返し(`soundRepeats(duration, minSeconds)` 回。最後の回を途中で切らない)、最初と最後の 5 ms はランプ)を `AudioContext` で音量 0.3 で鳴らす。鳴っている間は「■」で止められる。最初に 1 回だけバナーで説明。
  - 「CSV」と合わせて `screens/labHeadButtons.ts` の `createLabHeadButtons(getMeasurement, getName, toast, viewOptions): { el, sync(), syncView(), destroy() }` が play.ts に渡す(「表示」ボタンも持つ)。
- **音の面**(`sound: true`。`showsAmpSound(stage)`): 遊ぶ画面のグラフの見出し行に `screens/ampSoundButtons.ts` の `createAmpSoundButtons(stage, getMeasurement, toast): { el; sync(); stop() }` の「🔊 入力」(`amp-sound-input`。`inputSource` のある面だけ。いつでも。`showsInputSound(stage)`。波は `inputWave`)・「🔊 目標」(`[data-action=amp-sound-target]`。いつでも。`getReferenceWave(stage)`)と「🔊 出力」(`amp-sound-output`。測定のあとだけ。`ampSoundShown(kind, measurement)`。測定点 1。stale でも前の測定の音)を出す。
  - 鳴らす元は `ampSoundWave(stage, kind, measurement): { times; values } | null`。判定に fromS があれば `soundWindow(wave, fromS)` で fromS 以降だけをくり返す(T219。落ち着く前の波をくり返すとつなぎ目でプツプツ鳴るため)。fromS のない面は全体のまま。キャリアのある面(`dtS <= 1e-6`)は、窓で切る前に生のステップの値へ 0.2 ms の移動平均(`ui/soundSmooth.ts` の `movingAverage`。中心をそろえ、両端は窓を縮める)をかけて電波の揺れ(5 kHz の倍数)を除く(T223)。グラフ・判定は生の値のまま。判定が `oscillation` の面は、`soundWindow` のあとさらに `ui/wholePeriods.ts` の `wholePeriods(wave)` で整数個の周期に切る(中間を下から上へ横切る最初のステップから最後の 1 つ前まで。横切り 2 回未満はそのまま。目標・出力の両方)。音の大きさは `ampSoundScaleV(stage)` = `max(stage.soundScaleV ?? AMP_FULL_SCALE_V(2.5 V), 入力の |値| の最大)` を最大 0.8 にする(入力・目標・出力で同じ物差し)。最初のバナーは N = durationS − fromS として、くり返しが 4 回以下なら「N 秒の波を M 回くり返す」、それより多ければ「N 秒の波をくり返して約 1 秒」。

### 8.15 学ぶ

#### 状態・画面

- 状態(`state.ts`): `ScreenId` に `'learn'`。`AppState.learn: LearnState | null`(`{ lessonId: string | null; card; done: number[] }`。`lessonId` が null なら一覧、`card === cards.length` ならまとめ)。
  - `gotoLearn(store, lessonId = null, focusChapter?, returnStage?)`(`play` を捨てて最初のカードから。単元を開くときだけ `returnStage` を `LearnState.returnStage?: number`(ヒントから来た元の面)に覚える。カード・単元の面の行き来では保ち、一覧へ行くと消える。一覧へ行くときは `LearnState.focus?: LearnFocus`(`{ chapter } | { lesson }`)に、`focusChapter` があればその章、単元から戻るなら直前の `lessonId` を入れる。一覧が使ったら `clearLearnFocus`)・`setLearnCard`・`markCardDone`(重ならない)・`finishLesson(store): number`(`applyLearned` で記録して増えたコインを返す。2 回目からは 0)。`gotoStageSelect` は `learn` を null にする。`returnToStage(store)`(`gotoStage(store, returnStage)` で元の面を開き直し、`learn` を null に。`returnStage` がなければ一覧へ)。
- `app.ts` の `screenKey` は `learn:<lessonId ?? 'list'>`(カードの移動では作り直さない)。`screens/homeTabs.ts` の `homeTabs(store, 'puzzle' | 'learn')` → `nav.home-tabs`。`screens/learnLesson.ts` の `mountLesson`(`.learn-progress`・`.learn-body`・`.learn-nav`・`.learn-summary`・`button.learn-stage`)。
- `screens/learn.ts`: `mountLearn`(一覧の画面 `.learn-screen.learn-list-screen` > `div.stage-body` > 章の目次 + `.learn-list` > `section.learn-chapter` > `h2.learn-chapter-head#learn-chapter-N`(題「第 N 章 題 ✓」と `chapterCountText`)・`.learn-chapter-lead`・`div.learn-chapter-body` > `button.learn-lesson[data-lesson-id]`(修了で `.learned`・`.learn-check`))。章はいつも全部見せる(折りたたみなし)。
  - 章の目次は `createSectionNav`(8.11。`aria-label="章の目次"`)。項目は純粋な `ui/chapterNav.ts` の `chapterNavItems(save, chapters)`(`sub` は「単元 N」、`got` は `learnedCount`、`locked` はいつも false)、数と合計は `learnedText`(「修了 12 / 60」)。
  - 来たときの位置: `learn.focus` が `{ chapter }` なら `jump`(見出しを上に)、`{ lesson }` ならその行を `scrollIntoView({ block: 'center' })` してその章を `pin`。なければ一番上。
  - 幅: 一覧は `#app:has(> .learn-list-screen)` で 1100 px(パズルの一覧と同じ)、単元の画面は `.learn-screen` の 720 px。900 px 以上では `.learn-chapter-body` を `repeat(auto-fill, minmax(320px, 1fr))` の 2 列に。`worldLearnTarget(chapters, save)` はワールドの見出しの「学ぶ」の送り先。
- `screens/learnCards.ts`: `renderCard(card, { done, onDone })`(text・choice・number・tweak・build。figure は text・choice・number の先頭に出す)。`screens/learnModel.ts`: 純粋な `counterText`・`progressRatio`・`canAdvance`・`answerText`・`chapterCountText`。
- `screens/learnText.ts` の `inline(text): Node[]`・`blockEl(block)`(`p`・`div.learn-formula`・`div.learn-point`・`div.learn-warn`)。`src/learn/` の `illust.ts`・`figure.ts`・`richText.ts`・`validate.ts`。
- 「動かす」: `screens/learnTweak.ts` の `tweak(card, ctx)`(`.learn-tweak-options` > `.learn-tweak-option[aria-pressed]`、`.learn-readings`(`.hot`・`.burned`)・`.learn-heat` の札(盤のどの部品でも熱い・焼けたを出す)。選択肢ごとに盤・読み値をメモ化。2 つ試すと済み)。純粋な `screens/learnTweakModel.ts`: `tweakDone`・`heatBadge`・`readingLine`。
- 「組む」と単元の面(`state.ts`): `gotoLessonStage(store, stageId)`(`setDynamicStage(getLessonStage(id))` → `gotoStage`。`gotoStage` は `learn` を引き継ぐ)・`returnToLesson(store, solved)`(`screen: 'learn'`・`play: null`、solved なら `learn.card` を `done` に足す。`learn` が null なら `gotoLearn(store)`)。`saveBoardNow` は単元の面(`isLessonStageId`)を保存しない。
  - `screens/learnBuild.ts` の `build(card, ctx)`(問い・固定部品だけの図・`button.learn-build`「盤で組む」。済みなら `.learn-build-done` と `button.learn-build-again`)。`CardContext.onBuild(stageId)` を `learnLesson.ts` が `gotoLessonStage` につなぐ。
- パズルからのつなぎ: `stageSelect.ts` の `learnButton(chapterId, title, store)`(`chaptersForWorld(world.id)` がある見出しに `button.stage-world-learn`。`gotoLearn(store, null, chapterId)` で一覧のその章の見出しへ)。`screens/hintLessons.ts` の `hintLessons(store, stageId, beforeLeave)`(`lessonsForStage` があり単元の面でなければ `.hint-lessons` に `button.hint-lesson`。押すと `beforeLeave`(play.ts が `saveBoardNow`)→ `gotoLearn(store, id, undefined, stageId)`)。`returnStage` があると単元の画面の「←」は `aria-label="パズルへ戻る"` で `returnToStage`、まとめの `.learn-summary-nav` は「次の単元へ」(`returnStage` を引き継ぐ)・`button.learn-return-stage`「パズルに戻る」・「一覧へ」(折り返し可)。play.ts のヒントのシートが `hintBody` の下に足す。

#### 遊ぶ画面の単元の面(`stage.lesson`)

- ヘッダーの題は「練習: <title>」、戻るは `aria-label="単元へ戻る"` で `returnToLesson(store, false)`、コインは押せない表示(ショップへ行かない)。ヒントは面の `hints`。
- トレイは `isInventoryFree` で `allowedValues` と上限だけ(手持ち不足・買う導線は出ない)。
- 合格(測定・箱の「答える」)しても結果シートは出さない。`screens/lessonPassBanner.ts` の `completeLessonPass(store, show)`(今のカードを `markCardDone` で済みにして帯を出す)・`showLessonPassBanner({ stage, screen, onReference, onReturn })`(`.goal` の直後に `.lesson-pass`(`role=status`)を 1 つだけ挿す。「想定解を見る」(`showReference` の `backLabel: '盤にもどる'`)・「単元にもどる」)。帯は盤を開いている間残る。`createClearHandler`(`playPass.ts`)の `lesson` 分岐から呼ぶ。
- 結果シートを出す経路(`ResultOptions.onShop` は省略可。省くとボタンなし): 「次へ」が「単元にもどる」(`returnToLesson(store, true)`)、次の面の予告・締めの一言・コインの行・「ショップへ」は出さない。
- 合格の記録は `screens/playPassModel.ts` の純粋な `recordClear(save, stage, stars, measured)`(試し・単元の面は記録しない、自作は星だけ、ほかは `applyClear`)。

#### 書式・図

- `ui/staticBoard.ts` の `staticBoardSvg(stage, board, label)`(操作できない図。`createReferenceSvg` もこれを使い `reference-svg` クラスを足す)。`screens/learnFigure.ts` の `figureEl(figure)`(`.learn-figure`)が circuit・wave・levels・illust・table・symbol を出す。`fixed` は `withStageFixtures(stage, EMPTY_BOARD)`、`reference` は想定解。
- `learn/types.ts` の `LessonFigure`(図の型の和。`validate.ts`・`chapters.ts`・`learnFigure.ts` が使う)。`learn/figure.ts` の `figureBoard(stage, fig)`(図の盤面。`learnCircuit.ts`・`wave.ts` も使う)・`editParts`(`tweak.ts` も使う)。`learn/richText.ts` の `parseInline`(`learnText.ts` が使う)・`hasPairedEmphasis`(`validate.ts` が使う)。`learn/validateSymbol.ts` の `symbolFigure`(`validate.ts` が呼ぶ)。`learn/tweak.ts` の `tweakReadings`(`learnTweak.ts` が使う)。

**回路の図**(circuit)

- `src/learn/figure.ts`: `figureNeedsEvaluation(fig)`(readings・currents・potential・flow のどれか)・`figureEvaluation(stage, fig)`(`evaluateBoard`。図ごとに WeakMap でメモ化)・`figureReadings(stage, board, evaluation, atS?): FigureReading[]`(`{ label; text; anchor: { part } | { marker } }`。面の probes の最後の時刻の値。`atS` があれば `nearestStepIndex` のステップの値)。`currentText`・`voltageText` もここ(tweak.ts から再 export)。`CircuitFigure.atS?`(0〜durationS)は readings・currents・potential・flow と一緒にだけ。
- `ui/learnCircuit.ts` の `circuitFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-circuit` に SVG・置けなかった札の行 `.fig-rest`・凡例 `.fig-legend`・`figcaption`)と `lessonBoardSvg(stage, board, label?) → { svg; content; font }`(「動かす」カードも使う。`.fig-svg`、`contentBounds(…, 0.6, 4)`、`--fig-font`・`--fig-ratio`)。数値を重ねる図で issues があれば Error。
- 純粋な置き場所 `ui/learnCircuitPlace.ts`: `placeNotes(board, markers, notes, visible, bounds, font, taken?) → { placed; rest }`(吹き出し → 札 → 電流の札の順。`placeCalloutScored` に `bodyRect`・`scaledLabelRects`・`scaledMarkerRect` を足して避ける。引き出し線が配線・部品を横切る候補は後回し `leaderCrosses`)・`figureViewBox`・`anchorPin`・`noteWidth`・`markerScale`。範囲の中に横切らない場所がなければ、範囲を左右に `WIDE_EXTRA_X`(150 px)広げて探し直す。文字の大きさは `learnFigFont.ts` の `figureFont(view, box?)`(スマホ幅 325×300 px で 12.5 px 以上に見える 16〜22。広い図は 9.5 px に届くまで 22 を超える)。

**高さの図**(levels)と挿し絵

- 配置は純粋な `learn/levels.ts`: `levelsLayout(fig): LevelsLayout`(viewBox 320×220、`floorY`=184、`steps: LevelStep[]`(`x0`〜`x1`・`y`・`label`・`value`・`fraction`)、`links: LevelLink[]`(`arrow` 'down'/'up'/'flat'・`lines`・`textX`・`textY`・`anchor`))・`levelsLabel(fig)`(読み上げ)・`formatLevel`・`wrapEm`。文字は、下がる = 点線の右、上がる = 左、同じ高さ = 段の値の上の真ん中に置き、空き(全角 3 文字以上)を超えたときだけ折る。
- 素子: `LevelsFigure.parts?: (LevelPart | '')[]`(`LevelPart` = battery・resistor・diode・led・zener・box。`validate` が検証)。`learn/levelsParts.ts` の `placePart(type, x1, y1, y2): PlacedPart | null`(縦の線の真ん中。入らなければ null。高い側が上)。`LevelLink.part` があれば `textX` は記号の幅のぶん外へずれる。描くのは `ui/learnLevelsParts.ts` の `linkEls(link)`(素子ありは `.lv-wire` の実線 + `symbolShapes`、なしは点線 `.lv-link`)。
- 挿し絵: `ui/learnIllust.ts` の `illustFigureEl(fig)`(`figure.learn-figure.learn-illust` > `div.learn-illust-art`(最大 480 px)> `illustSvg` の SVG に `role="img"`・`aria-label`=alt)。色クラス `il-f-*`・`il-s-*` は `styles/learnIllust.css`、`--il-water`・`--il-flow`・`--il-burnt` は `base.css`。

**回路記号の図・表**

- 記号の図: `types.ts` の `SymbolFigure { kind: 'symbol'; items: SymbolItem[] /* 1〜4 */; caption? }`・`SymbolItem { part? | ground? | alt?(ちょうど 1 つ); label; wave?; closed?; pins? }`。検証は `learn/validateSymbol.ts`、描画は `ui/learnSymbol.ts`(`symbolFigureEl`)、配置の純粋な所は `ui/learnSymbolLayout.ts`(`pinLabels`・`tileBox`・`symbolScale`・`symbolFont`)。CSS は `styles/learnSymbol.css`。
- 表: `types.ts` の `TableData { head; rows; inputs?; hl?; caption? }`(`LessonBlock` の `{ kind: 'table' }` と `TableFigure`)。検証は `learn/validateTable.ts` の `tableOf`・`tableData`。描画は `ui/learnTable.ts` の `tableEl(t)`(`table.learn-table`。'1' は `td.bit-1`・'0' は `td.bit-0`、inputs の右に `.learn-table-split`、hl の行に `tr.hl`)・`tableFigureEl`・`tableBlockEl`。CSS は `styles/learnTable.css`。
- `WaveFigure.probes` は面の測定点か印(`markers`)の label(両方にあれば測定点)。`wave.ts` の `lineOf` が印なら `ev.pointNodes` の節点の電圧を `kind: 'voltage'` の線にする。
