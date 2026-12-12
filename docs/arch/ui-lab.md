# アーキテクチャ 8 節 UI: 実験室: 入口・play 画面・設定・回路例・問題を作る(8.14 の前半)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

### 8.14 実験室

#### 入口・状態・play 画面

- 入口: パズル・学ぶの一覧のヘッダー(`homeHeader`)の `button[data-action="open-lab"]`「🔬 実験室」(`aria-label="実験室"`。幅 559 px 以下は「🔬」だけ)。いつでも開ける。押すと `gotoStage(store, LAB_STAGE_ID)`。
  - 実験室の「←」は `gotoHome`(開いたときのホームのタブへ)。設定・回路のファイル・問題にする・試しから戻るの入り直しは `reenterStage(store, id)`(`home` を変えない)。
- `state.ts`: `gotoStage` は実験室のとき `save.lab.board` を `migrateLabBoard(board, save.lab.source)` と `fitLabBoard` に通して復元し(手持ちには合わせない)、保存がなければ `labInitialBoard()` で始める。`saveBoardNow` は `stageId === LAB_STAGE_ID` なら `saveLabBoard`。`replaceBoard(store, board)` は履歴に積まず今の盤面を差し替える。
- `play.ts` は `stage.lab` で分ける: ヘッダーは「実験室」・「ヒント」・コストの目安なし。
  - 鍵盤(T283)も同じ「設定」の口。`openSourceSheet` が鍵盤なら `screens/keyboardSheet.ts` の `openKeyboardSheet` に渡し、波の形(方形波・三角波・のこぎり波・正弦波)と「測定で押す音」(`board/keyboard.ts` の `KEY_NOTES` = C3〜C6 の白鍵 22 個。一覧にない今の高さは先頭に足す)を選ぶ。変更は履歴 1 件にまとめる。
  - カーブトレーサー(T292)も同じ「設定」の口。`openSourceSheet` がトレーサーなら `screens/tracerSheet.ts` の `openTracerSheet` に渡し、「測るもの」(2 端子・トランジスタ)と「直列の抵抗」(1 kΩ・100 Ω。「LED は焼けることがあります」の注)を選ぶ。変更は `setPartTracer`(`board/tracer.ts`)で履歴 1 件にまとめる。
  - お絵かきペン(T297)も同じ「設定」の口。`openSourceSheet` がペンなら `screens/penSheet.ts` の `openPenSheet` に渡す。絵を描くシート(T298): `svg.pen-grid`(`screens/penGrid.ts` の `createPenGrid(onTap)`。11×11 の点・点の間 28 px の viewBox・上が +Y。座標の変換は `ui/penGridModel.ts` の `gridToScreen`・`screenToGrid`)の点をタップすると `addPenPoint`(`board/pen.ts`。最後と同じ点・40 点目より先は足さない)で絵に足し、線は実線・最後から最初へ戻る線は破線・最初の丸は大きく・最後の丸は色違い。「1 つ戻す」(`undoPenPoint`。0 点で無効)・「全部消す」・点の数「12 / 40 点」・見本チップ 8 つ(`PEN_PRESETS` の順。押すと絵を置き換える)・周のチップ(1・2・4・8)。変更は `setPartPen`(`board/pen.ts`)で履歴 1 件にまとめる。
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
- 設定のシートの先頭に「モード」(通常 / 音響)。音響にすると `mode: 'audio'`(観測時間が 4 s 超なら 4 s に縮めて `dtS` を外す)、通常に戻すと `mode`・`soundScaleV` を外す。音響のときだけ、観測時間は `LAB_AUDIO_DURATIONS`、観測時間の下に「音量の基準」(自動 / `LAB_SOUND_SCALES`。自動は `soundScaleV` なし)。どれも `applyLabSettings` で入り直す。モード・音量の基準だけでは回路例の札(`example`)は外れない。
- 発音時間・余韻(T271): 音響モードで、時刻のスイッチ(timing を持つ部品)がどれも `start: 0`・flips 1〜2 個・同じ時刻のとき、観測時間の行の代わりに文の行・「発音時間」(`LAB_NOTE_LENGTHS` + 離さない)・「余韻」(離さないときは「押したあと」。`LAB_TAIL_LENGTHS`)を出す(`screens/labNoteRows.ts` の `noteRows`)。
  - `stages/labNote.ts`(純粋): `noteTimingOf(board, durationS): NoteTiming | null`、`withNoteTiming(board, settings, noteS, tailS): { board, settings } | { error }`。観測時間 = 離す(または押す)時刻 + 余韻。押す時刻は変えず、`dtS` は外す。4 s 超は error。
  - 選ぶと `applyLabNote` が盤と設定を一緒に保存して入り直す(履歴は初期化。観測時間が変われば回路例の札は外れる)。形が合わない時刻のスイッチがあるときは観測時間の行の下に ⏱ タイミング の案内を出す。
- 設定を変えても、シートは開き直して開いたまま(T274): 設定を変えると `reenterStage` で画面ごと作り直すので、古い画面の上のシートは消える。そこで作り直す前に `screens/labSettingsReopen.ts` の `requestLabSettingsReopen(scrollTop)` で頼みを残し、新しい `mountPlay`(`stage.lab`)が `takeLabSettingsReopen(): { scrollTop } | null`(1 回取り出したら消える)で受け取って `openLabSettings(screen, store, scrollTop)` を開き直す(シートの中のスクロール位置を戻す)。
  - 行(モード・観測時間・発音時間と余韻・音量の基準・ボードの大きさ・熱雑音)は、`openLabSettings` の `stay(change)` で包む: 頼みを残してから変更し、理由(error)が返ったら `cancelLabSettingsReopen()` で取り消す。理由は `.lab-error` に出し、シートは開いたまま。閉じるのは「閉じる」・外側のタップ・Esc だけ。
  - `noteRows` の最後の引数は `stay`(`(change: () => string | null) => string | null`)。
- 回路のシート: 「📁 回路」→ `openLabFiles`(詳しくは docs/decisions-log.md の「名前を付けて保存」)。
  - 「ファイルに書き出す」(`<名前>.circuit.json`。`ui/download.ts` の `downloadText`・`safeFileName`)と「ファイルから読む」(`input[type=file]`)。`game/labFile.ts` の `parseLabFile` で検証し、エラーは `.lab-error` に「読み込めません: 理由」と出して何も変えない。成功なら `importLabFile` で今の盤面を「(自動退避) 日時」で slots に退避し、ファイルの回路を(名前が重なれば「 (2)」を付けて)開いて入り直す。
  - 末尾の「📚 回路例を開く」(`button[data-action=lab-examples-open]`)は回路例の画面へ(下の「回路例」)。
  - 「📝 問題にする」(`button[data-action=lab-make]`)は下の「問題を作る画面」へ。
- CSV: グラフの見出し行の「CSV」(`.graph-csv`、`screens/labCsvButton.ts` の `createCsvButton`。実験室だけ・測定したあとだけ。`MeasureController.last()` の測定)→ `<名前>-wave.csv`(`ui/waveCsv.ts` の `waveCsv`)。

#### 回路例

- 音の面(`sound: true`)の回路例は音響モード(`mode: 'audio'`・`soundScaleV`)で開く。
- 入口: 実験室のヘッダーの `button[data-action=lab-examples]`「📚 回路例」(狭い画面は「📚」だけ。設定・回路のボタンも同じく狭いとアイコンだけ)と、回路のシートの「📚 回路例を開く」。`state.ts` の `gotoLabExamples(store)`(盤を保存して `screen: 'labExamples'`)・`leaveLabExamples(store)`(実験室へ。`home` は変えない)。
- 並びのモデル(純粋。`game/labExamples.ts`): `labExampleGroups(save): LabExampleGroup[]`(シンセのキット id `KIT_GROUP_ID` = 99 → カーブトレーサーのキット id `KIT_TRACER_GROUP_ID` = 98 → 見本 id 0 → ワールド。項目 `LabExampleItem { key; kind: 'sample' | 'stage' | 'kit' | 'tracer'; stageId?; worldId; no; name; open; sound; note? }`。鍵は `sampleKey(title)` = `sample:<題>`・`kitKey(title)` = `kit:<題>`(`stages/kitSamples.ts`)・`tracerKey(title)` = `tracer:<題>`(`stages/tracerSamples.ts`)・`stageKey(id)` = `stage:<id>`。開けるのは見本と、クリア済みか全開放の面と、キットを持っている(`kitExampleOpen`・`tracerExampleOpen`)ときのそのキットの回路。名前はクリア済みなら `circuitName`、まだなら面の題名)・`labExampleFile(key): LabFile | null`(毎回新しく作る。面は `stageExampleFile`)・`labExampleGraphMode(key): GraphMode | undefined`(開くときのグラフの種類。トレーサーのキットの回路だけ。`LabSample.graphMode`。画面は `play.ts` が `createLabGraphTools` の `initialMode` → `createLabScope(…, initialMode)` へ渡す。実験室を開き直した・「元に戻す」でも同じ)・`labExampleParts(key)`/`partTypesOfBoard(board)`(電池・信号源・電流計・スピーカーを除き `PART_TYPES` の順)・`partChips(types, max = 4)`・`isLabExampleKey`・`canOpenExample(save, key)`。
- **シンセのキットの回路**(T286。`stages/kitSamples.ts` の `KIT_SAMPLES`。見本と同じ `LabSample`。`Builder` は `labSamples.ts` から使い回す): ① いちばん小さなシンセ(鍵盤の音 → 乗算器の x、ゲート → 乗算器の y、出力 → 可変抵抗 10 kΩ = 音量 → OUT。離すと消える。15×13)② フィルタのシンセ(鍵盤 → 1 kΩ・1 kΩ の分圧 → 面 96 のサレン・キー → 乗算器の x、ゲート → 乗算器の y → OUT。離すと消える。つまみは、帰りのコンデンサ(可変コンデンサ 1 µF)= カットオフと共振、帰りの可変抵抗 10 kΩ = レゾナンス。21×15)③ フルセットのシンセ(②のフィルタ → 乗算器の上、ゲート → ダイオード → 面 101 の ADSR(22 µF・10 kΩ・10 kΩ・可変コンデンサ 10 µF = 余韻)→ 乗算器の下 → OUT。27×19。ダイオードは、離したとき鍵盤のゲートが 100 Ω で 0 V へ引いて ENV に逆向きのとげが出るのを防ぐ)。どれも音響モード・観測 0.5 s・刻み 2e-5 s・音量の基準 5 V・測定点は OUT1 だけ・スピーカーなし・鍵盤の既定はのこぎり波 A4。`labExampleIsSound` は `kit:` を true にする。
- 開く・戻す(純粋): `openLabExample(save, key, now)`(盤が初めのままでなければ「(自動退避) 日時」で退避し、回路例を新しい名前で開いて `LabSave.example` に鍵を持つ)・`resetLabExample(save, key)`(盤と設定を最初の形に。名前・保存した回路はそのまま)・`labHasWork(save)`(開くと置き換わる盤か。部品があり、初めの盤ではない。キーの順は見ない)・`labExampleBarText(save, board)`(札の文。鍵がなく盤が空なら null)。
- **カーブトレーサーのキットの回路**(T295。`stages/tracerSamples.ts` の `TRACER_SAMPLES`。15×13・観測時間 2 s。`graphMode` は ①〜⑤ が `'iv'`・⑥ が `'xy'`): ① 抵抗 2.2 kΩ ② ダイオード ③ LED ④ ツェナー 5.1 V ⑤ トランジスタ(トレーサーは「トランジスタ」・コレクタ ← +、ベース ← B、エミッタ → ⏚)は トレーサー(4,3)・直列 1 kΩ の + (7,2) に素子、もう片方 (9,2) を ⏚(y = 12)へ。測定点は OUT1 だけを + に置く(測定点が 0 だと検証エラーのため)。⑥ 中の仕組み: 信号源(三角波 9 V・0.5 Hz)→ 1 kΩ → 電流計 → ダイオード → ⏚、OUT1 はダイオードの上(トレーサーなし)。`labExampleIsSound` は `tracer:` を false にする。`Extra` に `tracer` を足した。
- 画面(`screens/labExamples.ts` の `mountLabExamples`。`.screen.stage-select.lab-examples`): ヘッダー「← 回路例」(`[data-action=lab-examples-back]`)・目次(`createSectionNav`。シンセのキットは id 99・番号の欄「鍵」、トレーサーのキットは id 98・「特」、見本は id 0・「見」。数は「開ける n / m」。`labExampleNavItems`)・欄はシンセのキット → トレーサーのキット → 見本 → ワールド(`h2.stage-world-head#lab-ex-world-N`)。カード `button.stage-card.lab-ex-card[data-example-key]`: 面番号(見本は「見本」)・名前・小さな図(面は `thumbOf`。見本は見どころの文)・部品(`.lab-ex-parts`。4 つ + 「ほか n」。開けるカードだけ)・音の面は ♪(`.lab-ex-sound`)。開けない面は薄く、錠前と「面 N をクリアすると並びます」で押せない。キットのカードは面番号の代わりに「キット」・見どころの文(`.lab-ex-body`)・♪ で、持っていなければ薄く、錠前と「ショップのシンセサイザーのキットで並びます」(`.lab-ex-kit-lock`。`KIT_LOCK_TEXT`。トレーサーのキットは `kind: 'tracer'` で「ショップのカーブトレーサーのキットで並びます」`TRACER_LOCK_TEXT`。♪ はなし)で押せない。押すと、`labHasWork` なら `confirmDialog`「今の盤面は置き換わります(保存した回路は残ります)」を出してから開き、実験室へ戻る(`pickLabExample`)。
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
