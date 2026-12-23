# アーキテクチャ 8 節 UI: 骨格・盤面の描画・配線と元に戻す(8 の前書き・8.1・8.2・8.4)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 8. UI(src/ui)

- 画面: `stageSelect`(面の一覧と星)、`play`(盤面・グラフ・トレイ)、`shop`、`learn`、`result`(play の上に重ねる)。
- スマホ縦画面が基準。上から ヘッダー(面の名前・コイン・ヒント)、盤面(下端に元に戻す/やり直す/全消去と道具)、グラフ(折りたたみ可)、部品トレイ。幅 520 px を上限に中央寄せ。
- 盤面とグラフは SVG。タップ領域は 44 px 以上。
- 色は CSS 変数で定義し、`prefers-color-scheme: dark` に対応する。グラフは色だけでなく線種で区別する(目標 = 破線、許容幅 = 帯、出力 = 実線)。
- 回路を変えるたびに `boardToNetlist → simulate → judge` を実行する。連続操作中は requestAnimationFrame で 1 フレーム 1 回にまとめる。
- 開発時だけ(`import.meta.env.DEV`)`main.ts` が `window.__cp` を出す: `goto(stageId)`、`loadReference(stageId)`、`getState()`、`addCoins(n)`、`resetSave()`、`unlockAll(on = true)`、`measure()`(演出なしで出力して結果まで進める)、`place(type, x, y, rot = 0, value?)`(`ui/devPlace.ts`。面の上限・在庫・許される値を無視して今の盤に部品を 1 個足す。履歴に 1 件。置けなければ console に理由を出して何もしない)。 解説を書くための `explainTry(stageId, change?)`・`explainPage(worldId)`(T344。使い方は `ui-learn.md` の「解説」)。
- UI の文言は日本語。

### 8.1 骨格

- `store.ts`: `createStore<T>(initial)` → `Store<T> { getState; setState(updater); subscribe(listener(state, prev)) → unsubscribe }`。updater が同じ参照を返したら通知しない。
- `state.ts`: `AppState { screen: 'stageSelect' | 'play' | 'shop' | 'learn'; play: PlayState | null; learn; save: SaveData; shopFrom: number | null; notice?; selectFocus?; home: 'puzzle' | 'learn' }`、`PlayState { stageId; history: History<BoardState>; granted; restored }`(`history.present` は固定部品込み)。`MountScreen = (root, store) => unmount` が各画面モジュールの形。
  - 遷移は `gotoStage(store, id)`(固定部品だけの盤面から始める)・`gotoStageSelect`・`gotoShop`(面から来たときは `play` を残す)・`gotoLearn`。
  - `home` は最後に開いたホームのタブ(`gotoStageSelect` で `'puzzle'`、`gotoLearn` で `'learn'`)。`gotoHome(store)` がそこへ戻る。`reenterStage(store, id)` は一覧を通して同じ面を入り直し、`home` を保つ(T239)。
  - `gotoStageSelect` は `selectFocus`(直前の面の id。実験室・自作・単元の面は入れない)に覚え、一覧(`stageSelect.ts`)が mount 時に該当カードを `scrollIntoView({ block: 'center' })` してから `clearSelectFocus` で消す(T205)。
- `app.ts`: `startApp(root, storage): AppStore`。`screen` か `play.stageId` が変わるたびに現在の画面を unmount して新しい画面を mount する(同じ面の中の `play.history` の変化では作り直さない。盤面などの再描画は各画面が `subscribe` で行う)。
- `dom.ts`: `h(tag, attrs, ...children)`。要素を作る小さなヘルパ。
- `screens/play.ts` のクラス名:
  - `.header`、`.goal`(目標の帯。`screens/goalBar.ts` の `createGoalBar(stage, onDetail): { el; destroy() }`。`.goal-text` に短い目標 `goalLine(stage)`(brief ?? goal)を 2 行まで、右端の「詳細」`.goal-more` で目標の全文 goal を下端のシートに(部品セットの面は目標文の下に「この面の部品」の一覧 `kitLines`)。「詳細」は `hasGoalDetail(stage)`(brief が goal と違う)なら常に、そうでなければ文がはみ出すときだけ(ResizeObserver)出す。文のタップも「詳細」と同じ)、`.board-area`(残りの高さを使う。上端中央に知らせのバナー `.board-banner`)。
  - `.graph-area`: 見出し行 `.graph-head`(左に「▶ 出力」`.graph-run`・測定結果 `.graph-info`・右端に開閉 `.graph-toggle`)/ 状態の行 `.graph-status` / `.graph-body`。`.collapsed` で状態の行と本体を畳む(狭い画面の単元の面だけ。ほかの狭い画面は下の「狭い画面のプレイ画面」)。開閉状態は play 画面のローカル変数。
  - `.tray`: 1 行目にコストの目安 `.tray-cost`、2 行目に部品トレイ `.tray-body`。部品を選んでいる間も出したまま。選んだ部品の操作は盤の上のツールバー `.part-toolbar`。
- 盤の下端の元に戻す/やり直す/全消去は 8.4。道具の行 `.board-tools` の並びは 表示・測定・履歴(`.history-group`)・編集。幅が足りないと 2 段になり、下の段が履歴と編集(`.history-edit`)。実験室の「測定点」(アイコン付きの `.board-probe`)はテスターグループ(`.tester-group`)の中、テスター・オシロの横に並ぶ。再生の行に変わる間は履歴を `.board-bar` の左へ移して押せるままにする(`playbackController.ts`。「測定点」は隠す)。
- `styles/`: 入口は `styles/index.css`(`main.ts` が読み込む)。**`@import` の順を入れ替えない**(後勝ちの上書きがある)。順序は `index.css` を見る。主題がまたがる規則もあるので、セレクタは grep で探す。新しい規則は、上書きしたい規則より後のファイルに足す。
- 色・余白・角丸・文字サイズは `:root`(`styles/base.css`)の CSS 変数(`--bg` `--surface` `--text` `--accent` `--tap` など)。暗い配色は `prefers-color-scheme: dark` で上書き。`#app` は幅 520 px 上限で中央寄せ、高さは `100dvh`。

#### 広い画面

- 条件は `@media (min-aspect-ratio: 1/1) and (min-width: 640px)`。JS は `layout.ts` だけで判断する: `WIDE_QUERY`、`isWide()`、`onWideChange(listener) → unsubscribe`、`sheetDock(host)`(広い画面で host の `.screen` の中の `.sheet-dock`。なければ null)、`dockOverlay(host, overlay, box) → cleanup`(広い画面ならオーバーレイに `.docked` を付け、箱をドックの下端に合わせる)。CSS は `styles/wide.css`(条件の文字列をそろえること)。
- 広い画面の play は `.screen.play` を grid にし、ヘッダーは全幅、左 `.play-main`(`.goal` と `.board-area`)、右 `.play-side.sheet-dock`(幅 `--side-width`。`.graph-area` と `.tray`)。狭い画面では `.play-main` `.play-side` は `display: contents` で 1 列のまま。
- 右の列: グラフは開閉ボタンを出さず常に開く。トレイは列の残りの高さを使い、種類のボタンは 3 列の格子(`.tray-types`)で、あふれたら縦スクロール。
- `openSheet` と `confirmDialog` が `dockOverlay` を呼ぶので、広い画面の play では右の列の下部に重なる。高さは中身しだい。解説のシートだけは `dockOverlay` が箱に書く `--dock-height`(列の高さ)を使い、いつも列いっぱいにする(カードで大きさが変わらないように)。幅も解説だけ、右端を列にそろえたまま画面の半分(`innerWidth × 0.5`。列より狭くはしない)まで広げ、盤の右半分に重ねる。
- ヘッダーは `screens/playHeader.ts` の `createPlayHeader(stage, store): PlayHeader`(戻る・題名・コイン・ヒント・電卓・実験室の回路と設定)。合格したときの処理は `screens/playPass.ts` の `createClearHandler({ store, stage, screen, openOverlay })`(`{ pass; answered }`)。
  - **「次へ ›」**: `screens/nextStageButton.ts` の `createNextStageButton(stage, store)` → `{ el; sync() }`(`.next-stage`。`play.ts` がセーブの変化で `sync` を呼ぶ)。行き先は純粋な `nextStageTarget(save, stage)`(結果シートの「次のステージへ」と同じ面)。クリアした面だけに出し、最後の面・次がまだ遊べない面・実験室・単元・自作・試しは null。結果シートを閉じた後・たたんだ間・編集中も押せる(演出の間はヘッダーごと `inert`)。狭い画面では、出ている間コイン(`.coins`)を隠す(`screens.css`)。
  - ブラックボックスの面ではヘッダーに「答える」と測った回数も出す。単元の面は `.screen.lesson`(`styles/lessonPlay.css`。狭い画面だけ)。
  - `ownsGood(save, 'calc')` のとき、ヒントの右に `button.calc-button`(「回路の電卓」)を出し、押すと `openCalc`。電卓・回路例・回路・設定のボタンの絵は `deskIcons.ts` の `headerIcon('calc' | 'examples' | 'files' | 'settings')`(大きさは `styles/labExamples.css`)。実験室のヘッダーは幅 439 px 以下で詰めて 360 px に収め、それより狭いと 2 行に折り返す(同 CSS。ボタンを足すときは 360 px で確かめる)。実験室の「回路」「設定」の文字は `.header-label`。電卓のボタンがあるときの狭い画面はアイコンだけにする(`styles/calc.css`)。
- テスター・範囲・消すのボタンは `screens/playBoardTools.ts`: `createBoardToolButtons(lab?, locked?): { tester, select, erase, probe? }`(locked = 故障の面は「範囲」「消す」を hidden)、`attachBoardTools(buttons, interaction, setTesterRow(on, diff)): { sync(); setTesterDiff(text) }`(3 つは同時にオンにならない。`sync()` は `onToolChange` でボタンの `.on` / `aria-pressed` を合わせる)。
- テスター中、ピンを立てられない所(空き地。ブラックボックスの中は除く)を動かさずに離すと、`tapGesture.ts` がテスターをオフにして `onToolChange()` で知らせる(ピンは残す・トーストなし。ドラッグ=パンでは切れない)。
- キー操作は `screens/playKeys.ts` の `attachPlayKeys(actions) → detach`(元に戻す・やり直す・`T` テスター・`+`/`=`/`;` 拡大・`-` 縮小・`F` 回路に合わせる・`Enter` 出力)。入力欄にフォーカスがあるとき、`isBlocked()`(シート・ダイアログが開いている・全消去の確認中・測定の演出中)のときは効かない。`Enter` はボタン・`role=button` にフォーカスがあるときはそちらに任せる。`SHORTCUTS`(ボタンの `title` の表記)と `shortcutHelpBody()`(「? 操作」のシートの本文)。
- マウスのホバー(`board/hover.ts` の `createHover(ctx)`、gesture が使う): ボタンを押していないマウスの移動で `pickTarget` し、接続点・配線は `.hover-pointer`、部品の本体は `.hover-grab`(テスター中は pointer)を svg に付け、接続点には輪 `.hover-point` を重ねる。描き直しのたびに `drawHover()` で付け直す。トレイで品物を選んでいる間と、押したとき・盤の外に出たときは消す。

#### 狭い画面のプレイ画面(T374)

- 広い画面でなく、単元の面でもないとき、`.screen.play` に `.compact` が付く。配置と状態は `screens/compactPlay.ts` の `createCompactPlay({ enabled, screen, graph, graphSvg, runButton, toggle, gtoggle, undo, redo, tools, toolButtons, tray, corner }): { notify(event); play(); playEnded(); sync(); coversLightly(); destroy() }`、見た目は `styles/compact.css`(`index.css` の最後)。
- **見出し行**(52 px): 戻す・やり直す・消すを `.compact-bar` へ移し、「道具」`.compact-more` を足す。幅の条件が変わったら(`onWideChange`)元の場所へ戻す。グラフの広い画面での開き直しもここが受け持つ。
- **「道具」**: `.tools-open` の間だけ `.board-tools` を盤の下端に 1 行で出す。オンの道具(テスター・オシロ・測定点・範囲の `aria-pressed`)があれば字が「測定中」などになり、押すとその道具のボタンを押す。`sync()` は `attachBoardTools` の `onSync` から呼ぶ。「全体」はこの行の高さを除かずに合わせる(`coversLightly()`。再生の間の「外す」も同じ)。
- **グラフの大小**: 大きい間だけ `.graph-big`。`notify('open' | 'toggle' | 'close' | 'edit' | 'tray')` → `screens/compactModel.ts` の `nextGraphBig(big, event, full)`(純粋。全画面の間は帯に戻さない)。`graphToggle.ts` の `delegate({ isOpen, set } | null)` で開閉を大小に置き換えるので、`gtoggle.set(true)`(全画面の `ensureOpen`)はどの配置でも「見えるようにする」。`open` は全画面だけで、「出力」では大きくしない(下の `play()`)。
- **再生の間は盤の大きさを変えない**: `.playback-on`。`ensureGraphOpen` → `play()`(広い画面・単元の面では false を返すので `gtoggle.set(true)`)で付き、`onPlayback(null)` → `playEnded()` で外れる(指が触れている間は、離すまで待つ)。トレイを `visibility: hidden` で隠し(高さは測る)、再生の行を盤の下(`--row-h` = 48 px。盤に重ねない)、帯を `--play-h` = `playGraphPx(trayH, logic)` = 64 + トレイ − 48 px にする。論理の面は 20 px 高くし、タイミングチャートを中で縦にスクロールする(真理値表は ▴ で)。状態の行に中身があるときは、論理の面を除いて帯を 22 px 低くして上に置く(線に重ねない。CSS だけ)。
- **帯**(64 px): svg を描くたびに(`MutationObserver`)`.g-frame` の位置から `bandGraphSize(bandH, svgH, frameTop, frameBottom)` で svg の高さとずらす量を求め、`--band-svg-h`・`--band-shift` に書く。枠を `.g-frame` で描かないグラフを足すと合わない。
- 論理の面は帯も真理値表も出さず、状態の行はトレイの上端に重ねる。実験室で鍵盤のパネルを開いている間も帯を出さず(畳むと出る)、状態の行は見出し行の上に重ねる。故障の面は空のトレイの 2 段を出さない。高さ 620 px 以下はトレイを 1 段、真理値表を 34 px にする。
- 再生の行へ移る履歴の入れ物は `.compact` では CSS で隠す(中は全消去だけ。`playbackController.ts` は配置を知らない)。

### 8.2 盤面の描画とズーム

- `format.ts`: `formatValue(type, value)`(「9 V」「10 kΩ」「100 µF」。値のない素子は空文字)。
- `board/geometry.ts`: `CELL = 40`(1 マスの px。描画は「ワールド座標」= 拡大率 1 の px)、`boardBounds(cols, rows)`(格子点の外側に 0.75 マスの余白を付けた `Rect`)、`rotatePx`、`contentBounds(board, markers, cols, rows)`(**回路の範囲**。マーカー・端子・配線の端点・値の文字・鍵・マーカーのタグを囲む長方形 + 余白 `FIT_PAD_CELLS` = 1.5 マス。`rail` のマーカーは y だけを含める。最小 `FIT_MIN_CELLS` = 7 マス四方で、`boardBounds` の内側に収める。何もなければ盤全体。回路の左端が x ≤ 3 か何も置いていないときは GND レール左端の接地記号と「GND」も含める)。
- `board/render.ts`: `renderBoard(svg, board, markers, view: BoardView{cols, rows}, movingIds?, switchAt?, stage?)`。svg の中身を毎回作り直す(viewBox は触らない)。
  - `stage` を渡すと置き場所の印と、動かせる固定部品(鍵の印を描かない)・OUT のタグの印(動かせるなら ⠿ `.marker-grip`、動かせないなら鍵 `.marker-lock`。幅 `MARKER_ICON_W`)を描く。渡さない(想定解を見る)と固定部品はすべて鍵、タグに印なし。
  - 盤の範囲に `.board-frame` を最初に描く。要素に `data-part` / `data-wire` / `data-marker` を付けてある。
- スイッチの開け閉めの記号: `symbolShapes(type, params?, rot?, state?: SwitchState)`(`SwitchState = { closed?: boolean; to?: 'a' | 'b' }` は `board/switchState.ts`。省略は開・a で、トレイ・ドラッグの影はこのまま)。`renderBoard(..., movingIds, switchAt?: SwitchAt)` の `SwitchAt = (part) => SwitchState | undefined` で部品ごとの状態を渡し、`updateSwitchSymbols(svg, board, switchAt, changed?)` で記号だけを描き直す。値の文字・鍵の位置は状態によらない。`switchStateAt(part, ctx, t)`(純粋)。画面側は `screens/switchSymbols.ts` の `createSwitchClock(ctx)`(`at` `reset(t)` `set(t, svg, drawn)`)が時刻を持つ。
- `board/labels.ts`: `layoutAnnotations(board, markers, bounds?)`。値の文字と固定部品の鍵の印を、候補を順に試して減点が最も少ないものに置く(同点は前の候補)。減点は 配線・端子・マーカー・先の文字との重なり、ほかの部品の `partBox` との重なり、盤の枠 `bounds`(`boardRect(cols, rows)`)からのはみ出し。`placeCallout` も末尾に `bounds?` を受け取る。`render.ts` と `testerMode.ts` が渡す。`sharedAnnotations(board, markers, bounds?)`(names なしの `layoutAnnotations` を盤・印の配列のオブジェクトと枠の値で覚えたもの。`ReadonlyMap`。`placeCalloutScored` の動かない障害物も同じ覚え。盤・印は作り直して更新する前提で、書き換えて使わない。T268)、`markerTagRect(m, markers)`(OUT などのタグの長方形。ふつうは右上、盤の枠を越えるなら左上)、`railSymbolAt(rail)`(レール左端の外側の接地記号の位置)。
- GND レールの描画: `render.ts` がレールの行に太い線 `.gnd-rail`(`.gnd-rail-line`)を描き、左端の外側に接地記号と「GND」(`.gnd-rail-text`)を 1 つだけ出す。レールの各点には GND 記号も●も描かない。配線中の `.conn-point` はレールの各点にも出る。
- `board/symbols.ts`: 回路図記号(rot 0 の局所座標、端子 a が原点・b が (80, 0)。spdt は common が原点)。文字は回さず、render がワールド座標で置く。端子の名前は `terminalMarks.ts` の `TERMINAL_MARKS`(`pin` は大きい文字、`bar` は上線を SVG の線で引く。ラッチの S̄・R̄・Q̄)。`pin` は `g.terminal-pin` にまとめ、値の文字(`text.label`)にはしない。単元・解説の図では `scalePins(svg, font)` が図の文字の大きさまで拡大する(倍率は純粋な `pinScale(font)`、上限 2 倍。遊ぶ盤は変えない。T384)。トレイのアイコンと置く前の影には出ない。
- LED の光(`board/ledGlow.ts`): `tailMean(times, values, fraction = 0.2)`、`ledBrightness(amps)`(0 mA 以下で 0、`LED_FULL_AMPS` = 20 mA 以上で 1、その間は比例)、`litMeanAround(times, values, t, half, minAmps?, gap?)`(窓の中で、電流が `LED_MIN_AMPS` 以上で続いている範囲だけの平均。切れ目が `LED_GAP_S` = 5 ms(標本間隔の 2 倍より短くしない)までならつなぐ。t の gap 以内に電流がなければ 0。流れ出す前・止まったあとに光を残さず、1 kHz の整流電流のような速い交流はつながって安定して光る)、`ledGlows(board, evaluation, around?)`(LED ごとの `{ id, x, y, level, ox, oy, rot }`。`around = { t, half }` があればその前後の `litMeanAround`(`LED_AROUND_FRACTION` = 0.05 は `screens/boardTime.ts` も使う前後の幅の割合)。評価がない・`issues` がある盤は空)、`renderLedGlows(svg, glows)`(svg の最後の子に `.led-glow-layer`(pointer-events なし)を描き直す。外側のにじみ `.led-glow` と芯 `.led-core`、本体の三角 `.led-glow-body`。形は純粋な `glowShape(level)`)。`play.ts` は `draw` のたびと評価のたびに呼ぶ。電位の層 `potentialLayer` の topLayer は光の層があればその前に入れる。
- `board/viewState.ts`(純粋): `ViewState { scale, x, y }`(x, y は表示領域の左上のワールド座標)、`fitView` `zoomAt` `panBy` `clampView`、`revealRect(view, rect, size, margin)`(T275。拡大率は変えず、rect + margin が入るまで最小だけ動かす。入っていれば同じ view)、`autoPanDelta(pointer, size)`(ドラッグ中の指が表示領域の端から `AUTO_PAN_EDGE_PX` = 32 px 以内のとき、`AUTO_PAN_STEP_PX` = 6 px のパン量を返す。領域の外なら 0)、`panWithin(view, dx, dy, bounds, size)`(`panBy` と同じ向きに動かし、盤の縁が見えたら止める。もう縁の外まで見えている向きには動かさない)。拡大率は 0.5〜3 倍(`fitView` だけは `FIT_MIN_SCALE` = 0.3 まで縮められる)。
- `board/viewport.ts`: `createViewport(svg, bounds, fitBounds = () => bounds, { fitInsets?() }): Viewport { fit(); panBy(dxPx, dyPx); autoPanBy(dxPx, dyPx)(自動パン用。`panWithin`。動いたら true); zoomBy(factor); reveal(rect, margin)(T275。`revealRect` でパン); getView(); onChange(listener) → unsubscribe; destroy() }`。
  - `bounds` は動かせる範囲(`clampView` に渡す)、`fitBounds()` は `fit()` と初期表示が合わせる範囲(play.ts は `contentBounds`)。`fitInsets` は `fitView(bounds, size, insets?)` に渡す除外の余白(play は `.board-corner` の上端より下)。`onChange` はパン・ズーム・表示領域の大きさが変わるたび(ツールバーを置き直すのに使う)。
  - 2 本指のピンチ/ドラッグ、ホイール(**ctrl / ⌘ なしはパン**、ctrl / ⌘ 付きとトラックパッドのピンチは拡大縮小)、中ボタン/スペース + ドラッグ。**1 本指のドラッグは扱わない**(何もない所のパンは interaction が `panBy` で行う)。2 本指・中ボタン・スペース + ドラッグの `pointerdown` では `stopImmediatePropagation` するので、編集用ハンドラは `createViewport` の後に登録する。
- 色は `styles/base.css` の `--part` `--part-fixed` `--wire` `--grid-dot` `--out` `--board-fill` `--board-edge`。盤面の svg は `.board-svg`(`touch-action: none`)。`.board-area` の上に高さ `--tools-h` の帯があり、そこに `.board-tools`(縮小 −・拡大 ＋・「回路に合わせる」`.board-fit`)を置く。svg はその下なので、ボタンは回路に重ならない。
- `state.ts` の `loadReference(store, stageId)` が想定解(固定部品込み)を盤面に読み込む。

### 8.4 配線と元に戻す

- `wiring.ts`(純粋): `connectionPoints(board, markers)`(接続点 = 部品の端子(固定部品も)・マーカー・配線の端点、重複なし)、`hitConnection(points, wx, wy, scale)`(配線の始点の当たり。部品本体より優先)、`snapConnection(points, wx, wy)`(離した位置から 0.6 マス以内で最も近い接続点。なければ null)、`tryWire(board, stage, from, to)`(同じ点・同じ 2 点・盤面の外は null。1 本だけを足す低レベルの関数)、`hitWire(board, wx, wy, scale)`(配線のタップ判定)。
- `connectedWires(board, markers, wireId): string[]`(その配線と、配線どうしの接続でつながる配線の id。一方の端点が他方の通る格子点にあればつながる。途中どうしの交差・部品の端子・GND レールの点は越えない)。
- **消しゴムと右クリック**: `board/eraseGesture.ts`。`eraseTargets(board, from, to, scale): MultiSelection`(なぞった間に通った、固定でない部品と配線。動かせる固定部品も含めない)・`startErase` / `moveErase` / `commitErase(ctx, sel)`(離すと `removeSelection` で 1 回の履歴にまとめて消す。つながっていた配線は残す)。`ctx.erasing` の見た目は部品が `.part-erasing`、配線が `.wire.erasing`。右クリック(T265): `rightClickErase(ctx, w, scale)` は `{kind: 'erased'}`・`{kind: 'fixed', message}`・`{kind: 'empty'}` を返す。`attachRightClickErase(ctx, locked, flash, toWorld, pasteAt)` は empty のとき `nearestGridPoint(w, cols, rows)`(`Math.round(w / CELL)` を盤の中に収めた格子点)で `pasteAt` を呼ぶ(gesture.ts が `selection.pasteAt` を渡す)。コピーしていなければ何も起きない。マウスのときだけ・故障の面では効かない条件は従来どおり。
  - `attachRightClickErase(ctx, locked, flash, toWorld)` は盤の `contextmenu` でメニューを出さず、直前のポインタがマウスのときだけ、`rightClickErase` で押した点の部品か配線(固定なら「固定の部品は消せません」「固定の配線は消せません」)をすぐ消す。故障の面(`locked`)では何もしない。
- **縦横の配線**: `branchPoints(board)`(既存の配線の途中の格子点。分岐の始点)、`leadAxis(sx, sy, wx, wy)`(押した位置から最初に 0.5 マス動いた向き `'h' | 'v'`。まだなら null)、`wireTarget(points, wx, wy, cols, rows)`(終点。0.6 マス以内の接続点を優先、なければ最も近い格子点、盤の外は null)、`planWire(from, to, axis)`(縦横なら 1 本、x も y も違えば L 字の 2 本。`'h'` の曲がり角は (終点x, 始点y)、`'v'` は (始点x, 終点y))、`planBlocked(board, plan, box?)`、`tryWirePath(board, stage, from, to, axis)`(L 字を 1 回の操作で足す。重複する区間は足さず、足すものがない・盤の外・部品の本体を通る/終わるなら null)。
- `hit.ts` の `pickTarget` は、配線に当たったとき `{kind: 'wire', id, branch}` を返す(`branch` は押した位置の近くの、その配線の途中の格子点または null)。接続点・`branch` からのドラッグで配線が始まり、何もない格子点からのドラッグはパンのまま。
- `interaction.ts`: 配線中は `Gesture.axis`(最初に 0.5 マス動いた向き。それまでは横が先)で L 字のプレビューを描く。置けない(部品の本体を通る・終わる、盤の外)ときはプレビューと終点を赤(`.wire-preview.invalid` `.conn-target.invalid`)にして、離しても作らない。接続点から 6 px 以上ドラッグすると配線(`Gesture.kind = 'wire'`)。プレビュー線・全接続点の印(`.conn-point`)・吸着先(`.conn-target`)を重ね描きする。
- タップの優先順位は 接続点 > 部品の本体 > 配線。配線をタップで選択(`.wire.selected`)、ツールバーは「配線 / 削除」(回転は出ない)。Delete / Backspace でも削除。
- `render.ts`: `junctionPoints` の点に●、`floatingEnds` の端点は白抜きの小さな円(`.wire-end.floating`)、`openTerminals` の点に黄色の輪(`.terminal-open`、`--warn`、`pointer-events: none`)。`renderBoard` の第 5 引数 `movingIds` の部品(動かしている・調整中で仮の盤面と違う部品)の端子には描かない(`interaction.ts` が `opts.draw(shown, moved)` で渡す)。
- **十字の切れ目**: `ui/board/crossings.ts` の `wireCrossings(board, markers): { point; under }[]`(横の配線の途中と縦の配線の途中が交わる点。交点に端点・端子・印があれば含めない。`under` は縦の配線の id。固定の配線も含む)と `renderCrossings(board, markers)`(縦の線の交点の上下を盤の背景色 `.wire-gap`(stroke `--board-fill`、`pointer-events: none`)で覆う。横の線は覆わない)。`renderBoard` が部品の後(電位の層・電流の層より上)に `.wire-gaps` として入れる。当たり判定・選択の見た目は変えない。学ぶの図・サムネイルは対象外。
- `state.ts`: `undoBoard(store)` / `redoBoard(store)` / `clearAll(store)`(固定部品以外と配線を消して履歴に 1 件積む。消すものがなければ何もしない)。
- `dialog.ts`: `confirmDialog(host, message, okLabel): Promise<boolean>`。全消去の確認に使う(`confirm()` は使わない)。
- `play.ts`: 元に戻す・やり直すは履歴の有無で `disabled`。Ctrl/⌘+Z、Ctrl/⌘+Shift+Z(Ctrl+Y も)。確認ダイアログの間はキー操作を盤面に渡さない。
