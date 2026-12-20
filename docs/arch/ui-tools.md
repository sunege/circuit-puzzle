# アーキテクチャ 8 節 UI: 値の変更とクリア・面 6〜10・テスター・オシロ・上限と想定解(8.6・8.8・8.10・8.10b・8.11)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

### 8.6 値の変更とクリア

- **交換**: 置いた部品の値は、ツールバーの「⇄ 交換」(値のある部品と、種類を選べるまとまりの部品。いつも押せる)で開くポップアップ `board/swapPopover.ts` の `openSwapPopover(opts): Popover`(`.popover.swap-popover`)で替える。値のない部品には出さない(まとまりの部品を除く)。
  - **2 つのタブ**(値のある種類。単元の面と、`allowedValues` で値が決まっている種類(実験室を除く)はタブなしで `lessonSwapKeys` のチップ 1 段): 上の `.swap-tabs` の「★ お気に入り」「すべて」(`aria-pressed`)。最後に選んだタブを `ui/lastUsed.ts` の `lastSwapTab()` / `setLastSwapTab()`(アプリを開いている間だけ。初めは ★)で覚え、★ のタブに使える ★ がなければ「すべて」で開く。
  - **★ お気に入り**: `board/swapOwned.ts` の `createSwapOwned(opts): HTMLElement`(`.swap-owned`)。並びは `swapModel.ts` の `favoriteSwapKeys(save, stage, board, part)` = 今の値と、その種類の ★ のうち交換できる値(値の順)。持つ値のある桁が 2 つ以上なら桁のタブ(`ownedDecadeGroups`)。★ が 1 つもなければ `note`「★ はまだありません。「★ を編集」で付けられます」。下端の `.swap-actions` に「★ を編集」`.swap-tidy`(`onTidy`)。
  - **すべて**: `valueGrid`(今の値を `selected`。実験室・自作の問題は `lab`。今の値のチップ `.vg-chip.current` は「いま」の札)。★ の値は下段に「★」。パズルでは上に部品代 `.stock-cost`。押すとそのまま交換する。
  - **★ を編集**: `showEdit` が在庫の全部の値のトグルの格子(`favoriteChipInfo`)に切り替え、見出しの左に「完了」`.swap-back`(★ のタブに戻る)。マスを押すと `toggleFavorite(key)`(盤の部品は変えない)して `grid.update()`。
  - チップは `swapChoice(save, stage, board, part, key): SwapChoice` と `swapChipInfo(choice, favorite?)` で決める: `current` / `swap`(押すとそのまま交換。在庫にある値、実験室・自作の問題は候補のすべて)/ `blocked`(押せない。allowedValues にない・未解放)。`allSwapKeys(save, stage, board, part)` は「すべて」に並ぶ押せる値(今の値を含む。単元の面は候補にない `allowedValues` の値も含む。値の順。T253 の ◀ ▶ が使う)、`allSwapCount` はその数。
  - 交換は `selection.ts` の `swapSelected` → `setPartValue`(履歴に 1 件。位置・回転・配線はそのまま)。交換したら閉じる。もう一度「交換」で閉じる(`aria-expanded`)。選択が変わる・部品の値や種類が変わると閉じる(`OpenPop.type`)。
- **種類の交換**: まとまりのある部品では、中身を `swapOwned.ts` の `createSwapFamily({ types, chipInfo, onPick })`(`.swap-owned.swap-family`。在庫の段はない)にする。並べる種類は `swapModel.ts` の `familySwapTypes(save, stage, part)`(今の種類と、トレイに出る仲間 = `placement.ts` の `trayTypeShown(stage, t, save)`)、文字は `FAMILY_MEMBER_LABELS`。替える先の種類が面の上限に達していれば `blocked`。押すと `swapSelected` → `setPartType`(履歴は 1 件。`setLastUsed`)。「⇄ 交換」は `canSwapFamily(save, stage, part)` のときも出す(`SelectionToolbarHandlers.canSwapType`)。
- `screens/hintSheet.ts`: `hintBody(hints, shown, onReveal(n), onGhost?): HTMLElement`(「ヒント k / n」`.hint-count`、`ol.hint-list` に開いた段 `.hint-step`、「次のヒントを見る」`.hint-next`。前の段は残し、最後まで出したらボタンを消して「閉じる」にフォーカス)と純粋な `clampShown(total, shown)`。
- `popover.ts`(DOM): `openPopover(host, anchor: () => AnchorRect | null, body, opts?): Popover { el; reposition(); close() }`。`opts` は `{ title?; className?; width?(既定 340); prefer?() → 'above' | 'below'; over?() → AnchorRect | null; onPlace?(side); ignoreOutside?(target) → boolean; onClose? }`。
- `valueSlider.ts`(調整のスライダ): 純粋な `settingToPosition` / `positionToSetting`(0〜`SETTING_STEPS` = 1000)・`stepSetting`・`settingSliderLabel` と、DOM の `createSettingSlider({ preview, commit })`(`preview` は仮の盤面(`override`)で描き直すだけ、`commit` で `pushBoard` を 1 回)。
  - host(`.board-area`)の中に絶対配置(z-index 4)。見出し `.popover-head`(`.popover-title` と ✕ `.popover-close`)と中身 `.popover-body`(スクロール)。外側の pointerdown(`ignoreOutside` を除く)・Esc(window の capture で受けて止める)・✕ で閉じる。パン・ピンチは pointerdown で閉じ、ホイールのズームは `viewport.onChange` → `reposition`。
  - 位置は純粋な `popoverPlace.ts` の `placePopover(anchor, size, area, prefer) → { x; y; w; maxH; side: 'above' | 'below' | 'fill' }`。「調整」「タイミング」は prefer = ツールバーの反対側で、ツールバーと同じ側か `fill` に出たらツールバーを `.concealed` で隠す。交換は `over` = ツールバーで、`placeOver(over, size, area)`(`side: 'over' | 'fill'`)がツールバーに重ねて出す(上端をそろえて下へ広げ、入らなければ上へずらす。「交換」のボタンから指・マウスを遠くへ動かさないため。部品は隠れてよい)。その間ツールバーは隠す。測定の演出中(`.powered`)は CSS で隠す。CSS は `styles/popover.css`。
- `sheet.ts`: `openSheet(host, { title, body, actions, className?, corner?, onKey?, onDismiss?, interceptDismiss?, passKeys? }): Sheet { el; close() }`。下端のシート(`.sheet-overlay` `.sheet`)。外側のタップ・Esc で閉じる。`interceptDismiss(how: 'outside' | 'escape')` が true を返すとそのタップ・Esc で閉じない。広い画面の play では右の列の下部に出る(8.1「広い画面」)。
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
- `play.ts`: `.board-tools` に「テスター」ボタン(`.board-tester`、`aria-pressed`、ピンを立てる間は `.on`。ピンを刺したままオフの間は `.has-pins` で `data-pins` の印)と真上の「外す」(`.tester-clear`、ラベルは「テスターのピンを全部外す」。ピンがあるときだけ)。
  - 2 つは `screens/playBoardTools.ts` の `BoardToolButtons.testerGroup`(`.tester-group`)に入れ、「ピンを外す」はテスターの真上に浮かせる。再生の行を出している間は `testerGroup` ごと再生の行に移す(`measureController`・`playbackController` の `tester` は `HTMLElement`。そこでオンにしても電流の流れは止めない。道具の行でオンにすると止める = `attachBoardTools` の第 4 引数 `onTesterOn`)。
  - 「範囲」「消す」「測定点」を押すとピンを立てる状態は切れる(ピンは残る)。読みは観測時間全体から。「2 点の差」と案内文はグラフの状態の行 `.graph-status` に出す(手がかりがあればそちらが優先。ピンを立てる間は案内か差、刺したままの間は 2 本あるときの差だけ)。クリアの判定には使わない。

### 8.10b オシロ(T257)

- 出す面: `puzzleView.ts` の `canScope(stage)` = `canViewPuzzle` の面 + ブラックボックスの面と論理の判定のパズルの面(T306。どちらも左の軸が電圧なら)。実験室・単元の面には出さない。
- 論理の面の「タイミング」では線を重ねず、隠していないピンを CH1・CH2 の段にする(8.5 の T305・T306 の段落)。
- `scopeModel.ts`(純粋): `ScopePins { ch: [点 | null, 点 | null]; order }`(`NO_SCOPE_PINS`)、`tapScopePin(pins, p)`(立っている点なら外す・空いたチャンネルへ CH1 → CH2・2 本なら先に立てたほうを移して番号を保つ)、`clearScopePins`、`scopePinCount`、`scopePinsKey`、`scopeSeries(evaluation, point, win, n) → Series | null`(`pointNodes` の節点の電圧を窓 win の n 点で。節点なし・評価なし・検証エラーは null)。
- 盤: `board/scopeMode.ts` の `createScopeMode(ctx)`(ピンを立てる状態・ピン・絵 `.scope-pin.ch-N` = チャンネルの色の輪と「1」「2」の札。吹き出しなし。ピンは面を開いている間だけ)。`BoardInteraction` に `setScope(on)`・`isScope()`・`scopePins()`・`clearScopePins()`、`InteractionOptions.onScopeChange?()`(ピンが変わるたび)。テスターとオシロの立てる状態は同時に 1 つだけ(`setPinTool`)。gesture・tapGesture は `PinTool`(`testerMode.ts`。オンのほうに立てる。立てられる点はテスターと同じ)を受け取る。
- グラフ: `GraphInput.scopeLines?: ScopeLine[]`(`{ ch; evaluation; point; hidden; toggle; faded }`)。`graphScope.ts` の `scopeTraces(lines, win, n)`(線が取れたチャンネルだけ。点は出力と同じ窓・点の数)・`scopeRangeSeries`(出している線だけ。左の軸の範囲に入れる)・`scopeLegendItems`(「オシロ1」「オシロ2」。`OwnToggle` の key `scope1`/`scope2`、隠すと `.off`)・`appendScopeLines`(`.g-scope.ch-N`、出力の線の上、太さ 1.5、`faded` は `.faded` = 不透明度 0.55)。色は `--scope-1`・`--scope-2`(`styles/scope.css`)。演出中(reserve)は描かない。判定・🔊・CSV・再生の輝点には入れない。
- 画面: `screens/scopeTool.ts` の `createScopeTool({ refresh, setStatus, evaluate, present }): ScopeTool { attach(interaction); lines(now, last); key(); changed(); sync() }`(チャンネルの出し隠しを持つ)。`MeasureControllerOptions.scope` に渡し、measureController は `lines(いまの回路の評価, 最後の出力の評価)` を作り、`key()` を描き直しの鍵に入れる(ピンを立てるとすぐ描き直す)。
- **線はいまの回路から(盤を変えるとすぐ変わる)**: 「いまの回路の評価」は、測定した盤面のまま(試しの線が出ない)なら出力の評価、それ以外(出力の前・盤を変えたあと・つまみを動かしている途中)は盤が変わるたびの評価(試しの線と同じ `live`。出力と同じ評価)。出力を押さなくても線と値が変わる。`changed()` はピンがあれば `evaluate(present())`(評価の予約の `evaluateNow`。済んでいれば何もしない)をしてから描き直す。いまの回路が解けない(検証エラー)ときは最後の出力の評価を薄く(`faded`、0.55)、それもなければ線なし。判定・星・結果・🔊・OUT の線は出力のときだけ(出力の前は縦軸の範囲もオシロの線から)。
- パズルの面は「出力」を押すと電圧の拡大を「全体」に戻す(`labView.ts` の `resetVolt`。`volt: null` で上下の移動も消える。実験室は変えない)。
- 状態の行: ピンを立てる間は `setScope(true)` で「点をタップすると、その電圧の波形がグラフに重なります(2 本まで)」。

### 8.11 上限の見せ方と想定解

- `placement.ts`: `availabilityReason(save, stage, board, key)` → `'ok' | 'stageLimit' | 'inventory'`(`AvailabilityReason`)。置けるなら ok、その種類を置いた数が面の上限に達していれば stageLimit、そうでなくその品物が在庫にない(trayItems に出ない)なら inventory。自由な面では電池だけが stageLimit になる。
- `screens/result.ts`: `ResultOptions.onReference`(結果シートの「想定解を見る」)と、一覧用の `remainingStarsText(cleared, stars)`(「あと: 精度・コスト」。クリア済みで星が欠けている面だけ。それ以外は null)。`screens/stageSelect.ts` が星の下に `.stage-rest` で出す。
- **面の一覧**: `screens/stageSelect.ts` はスクロールする箱 `.stage-worlds` に、ワールド(`stages/worlds.ts` の `groupByWorld`)ごとの `section.stage-world` を並べる。
  - 見出し `h2.stage-world-head` は 番号・題・表示の番号の範囲(`displayNo` の最初〜最後)・右端に `worldStarsText(worldStars(save, stages))`(`.stage-world-stars`、全部取ると `.complete`)。
  - その下の `.stage-grid`(幅 520 px 以下は 2 列、それより広いと `repeat(auto-fill, minmax(200px, 1fr))`。一覧の間だけ `#app:has(> .stage-select)` で幅の上限を 1100 px に広げる)に `button.stage-card` を並べる。1 枚に 番号・題名・サムネイル `.stage-thumb`・星と「あと: …」・新登場の素子(`stage.debut` の種類を `symbolIcon` + 名前、`.stage-debut`)。
  - クリア済みは `.cleared`、鍵のかかった面は `.locked`(`disabled`。鍵の印と `lockText(id)` の「面 N をクリアすると解放」(N は `displayNo`。条件が 2 つなら「面 N か面 M をクリアすると解放」。`unlockSources` から作る)`.stage-lock`)。サムネイルは面ごとに 1 回作って複製する。想定解のシミュレーションが要る(全部の面で約 2 秒)ので、一覧を作るときには描かない: `thumbOf` はまだ描いていない面に空の `svg.thumb` を返し、`IntersectionObserver` で見えたものから `ui/drawQueue.ts` の `createDrawQueue(draw, schedule)` で 1 枚ずつ差し替える。起動の道筋で `getTarget` を全部の面に呼ばないこと。
  - 目次の共通の部分(T235・T236): 純粋な `ui/sectionNav.ts` の `SectionNavItem { id; title; sub; got; total; complete; locked }`・`sumItems(items)`・`activeSectionId(tops, scrollTop, threshold)`(見出しが `scrollTop + threshold` 以下の最後の項目。なければ最初)。
  - ワールドの目次の中身は `ui/worldNav.ts` の `worldNavItems(save, groups)`(`sub` は「面 1〜8」、星は `worldStars`、鍵は最初の面の `canPlay`)・`totalStars`(= `sumItems`)。`worldStars` / `worldStarsText` もここ(`stageSelect.ts` は再輸出)。
  - DOM は `screens/sectionNavView.ts` の `createSectionNav(list, { ariaLabel, headSelector, idOfHead, label, statText })` → `{ el, render(items, { text, label }), sync(), pin(id), jump(id), destroy() }`。`nav.section-nav` の先頭に合計 `.section-nav-total`、続けて `button.section-nav-item`(`data-section-id`、`.complete` / `.locked`、光る項目は `.active` + `aria-current="true"`。中は `.section-nav-no`・`-title`・`-mark`・`-size`(`sub`)・`-stat`・`-bar`)。一覧と目次は `div.stage-body` に入れる。面の一覧は `aria-label="ワールドの目次"`、見出しは `.stage-world-head#world-N`。
  - 押す(`jump`)と一覧の箱を見出しが上に来る位置へ `scrollTo`(アニメーションなし)し、その項目を `pin`(利用者がスクロールするまで光らせる)。光る項目は箱の `scroll` を `requestAnimationFrame` で間引いて決める(しきい値は箱の高さの 1/3、一番下の 1 画面分では箱の下端まで広げる)。光る項目が目次の外に出たら目次の `scrollLeft` / `scrollTop` だけ合わせる。面から戻ったとき(`selectFocus`)はその面のワールドを `pin`。
  - 切り替えは `styles/sectionNav.css` の `@media (min-width: 900px)` だけ: 以上は左に幅 200 px の縦の目次(題は … で切り、`sub`・数・細い進み具合の棒。目次の中だけスクロール)、未満は一覧の上に横に流せる番号だけのチップのバー。
- `screens/reference.ts`: `showReference(host, { stage, board, onBack, backLabel? })`(`board` が null ならコストの行を出さない)。`createReferenceSvg(stage)` が想定解(固定部品込み)を `renderBoard` で読み取り専用の svg に描き、viewBox は `contentBounds`。`costComparison` / `costVerdict` は「想定解 65 コイン / あなた 65 コイン」と一言。開くのは `explainControl.ts`(解説のない自作の問題の結果シート)と単元の面の帯。
- **解説の入口**(T343): `screens/explainControl.ts` の `createExplainControl({ store, stage, screen, button, openOverlay, lessons })` → `{ openFromResult(board, onBack); cleared(board) }`。ヘッダーの「解説」の出し隠しは純粋な `explainVisible(save, stage)`(`stageExampleOpen` と同じ条件。実験室・単元・自作・試しの面は出さない)。パズルの面には全部解説がある(`explain.test.ts`)。結果シートから `showReference` を開くのは、解説のない自作の問題だけ(T362)。画面を作るとき、解説のある面(実験室・単元・自作・試し以外)では `loadExplains` を呼んでおく(T364)。ヘッダーの「解説」は読み終えてから開き(失敗していたらもう一度読む)、それでも読めなければ想定解のシート(`showReference`)を開く。待つ間に画面を離れたら開かない。結果シートは読み終えていれば 1 文と「解説を見る」、読めていなければ従来どおり「想定解を見る」。読んでいたカードは画面を離れるまで覚える。ヘッダーから開いたときの「あなた」の盤は、この画面でクリアした盤、なければクリア済みの面の `lastBoard`(クリアのあとに編集すると、その盤に変わっている)。
- **解説のシート**: `screens/explainSheet.ts` の `showExplain(host, { stage, explain, board, lessons, start, onCard, backLabel, onBack })`。初めての図は「計算中…」を出して次のフレームで描き、1 度描いた図はすぐ描く。CSS は `styles/explain.css`。
