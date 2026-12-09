# アーキテクチャ 8 節 UI: 骨格・盤面・配置・配線・ツールバー(8 の前書き・8.1〜8.4・8.9)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 8. UI(src/ui)

- 画面: `stageSelect`(面の一覧と星)、`play`(盤面・グラフ・トレイ)、`shop`、`learn`、`result`(play の上に重ねる)。
- スマホ縦画面が基準。上から ヘッダー(面の名前・コイン・元に戻す/やり直す/全消去)、盤面、グラフ(折りたたみ可)、部品トレイ。幅 520 px を上限に中央寄せ。
- 盤面とグラフは SVG。タップ領域は 44 px 以上。
- 色は CSS 変数で定義し、`prefers-color-scheme: dark` に対応する。グラフは色だけでなく線種で区別する(目標 = 破線、許容幅 = 帯、出力 = 実線)。
- 回路を変えるたびに `boardToNetlist → simulate → judge` を実行する。連続操作中は requestAnimationFrame で 1 フレーム 1 回にまとめる。
- 開発時だけ(`import.meta.env.DEV`)`main.ts` が `window.__cp` を出す: `goto(stageId)`、`loadReference(stageId)`、`getState()`、`addCoins(n)`、`resetSave()`、`unlockAll(on = true)`、`measure()`(演出なしで出力して結果まで進める)、`place(type, x, y, rot = 0, value?)`(`ui/devPlace.ts`。面の上限・在庫・許される値を無視して今の盤に部品を 1 個足す。履歴に 1 件。置けなければ console に理由を出して何もしない)。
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
  - `.graph-area`: 見出し行 `.graph-head`(左に「▶ 出力」`.graph-run`・測定結果 `.graph-info`・右端に開閉 `.graph-toggle`)/ 状態の行 `.graph-status` / `.graph-body`。`.collapsed` で状態の行と本体を畳む。開閉状態は play 画面のローカル変数。
  - `.tray`: 1 行目にコストの目安 `.tray-cost`、2 行目に部品トレイ `.tray-body`。部品を選んでいる間も出したまま。選んだ部品の操作は盤の上のツールバー `.part-toolbar`。
- ヘッダーの元に戻す/やり直す/全消去は 8.4。
- `styles/`: 入口は `styles/index.css`(`main.ts` が読み込む)。**`@import` の順を入れ替えない**(後勝ちの上書きがある)。順序は `index.css` を見る。主題がまたがる規則もあるので、セレクタは grep で探す。新しい規則は、上書きしたい規則より後のファイルに足す。
- 色・余白・角丸・文字サイズは `:root`(`styles/base.css`)の CSS 変数(`--bg` `--surface` `--text` `--accent` `--tap` など)。暗い配色は `prefers-color-scheme: dark` で上書き。`#app` は幅 520 px 上限で中央寄せ、高さは `100dvh`。

#### 広い画面

- 条件は `@media (min-aspect-ratio: 1/1) and (min-width: 640px)`。JS は `layout.ts` だけで判断する: `WIDE_QUERY`、`isWide()`、`onWideChange(listener) → unsubscribe`、`sheetDock(host)`(広い画面で host の `.screen` の中の `.sheet-dock`。なければ null)、`dockOverlay(host, overlay, box) → cleanup`(広い画面ならオーバーレイに `.docked` を付け、箱をドックの下端に合わせる)。CSS は `styles/wide.css`(条件の文字列をそろえること)。
- 広い画面の play は `.screen.play` を grid にし、ヘッダーは全幅、左 `.play-main`(`.goal` と `.board-area`)、右 `.play-side.sheet-dock`(幅 `--side-width`。`.graph-area` と `.tray`)。狭い画面では `.play-main` `.play-side` は `display: contents` で 1 列のまま。
- 右の列: グラフは開閉ボタンを出さず常に開く。トレイは列の残りの高さを使い、種類のボタンは 3 列の格子(`.tray-types`)で、あふれたら縦スクロール。
- `openSheet` と `confirmDialog` が `dockOverlay` を呼ぶので、広い画面の play では右の列の下部に重なる。
- ヘッダーは `screens/playHeader.ts` の `createPlayHeader(stage, store): PlayHeader`(戻る・題名・コイン・元に戻す・やり直す・全消去・ヒント・電卓・実験室の回路と設定)。合格したときの処理は `screens/playPass.ts` の `createClearHandler({ store, stage, screen, openOverlay })`(`{ pass; answered }`)。
  - ブラックボックスの面ではヘッダーに「答える」と測った回数も出す。単元の面は `.screen.lesson`(`styles/lessonPlay.css`。狭い画面だけ)。
  - `ownsGood(save, 'calc')` のとき、ヒントの右に `button.calc-button`(「回路の電卓」)を出し、押すと `openCalc`。実験室の「📁 回路」「⚙ 設定」の文字は `.header-label`。電卓のボタンがあるときの狭い画面はアイコンだけにする(`styles/calc.css`)。
- テスター・範囲・消すのボタンは `screens/playBoardTools.ts`: `createBoardToolButtons(lab?, locked?): { tester, select, erase, probe? }`(locked = 故障の面は「範囲」「消す」を hidden)、`attachBoardTools(buttons, interaction, setTesterRow(on, diff)): { sync(); setTesterDiff(text) }`(3 つは同時にオンにならない。`sync()` は `onToolChange` でボタンの `.on` / `aria-pressed` を合わせる)。
- テスター中、ピンを立てられない所(空き地。ブラックボックスの中は除く)を動かさずに離すと、`tapGesture.ts` がテスターをオフにして `onToolChange()` で知らせる(ピンは残す・トーストなし。ドラッグ=パンでは切れない)。
- キー操作は `screens/playKeys.ts` の `attachPlayKeys(actions) → detach`(元に戻す・やり直す・`T` テスター・`+`/`=`/`;` 拡大・`-` 縮小・`F` 回路に合わせる・`Enter` 出力)。入力欄にフォーカスがあるとき、`isBlocked()`(シート・ダイアログが開いている・全消去の確認中・測定の演出中)のときは効かない。`Enter` はボタン・`role=button` にフォーカスがあるときはそちらに任せる。`SHORTCUTS`(ボタンの `title` の表記)と `shortcutHelpBody()`(「? 操作」のシートの本文)。
- マウスのホバー(`board/hover.ts` の `createHover(ctx)`、gesture が使う): ボタンを押していないマウスの移動で `pickTarget` し、接続点・配線は `.hover-pointer`、部品の本体は `.hover-grab`(テスター中は pointer)を svg に付け、接続点には輪 `.hover-point` を重ねる。描き直しのたびに `drawHover()` で付け直す。トレイで品物を選んでいる間と、押したとき・盤の外に出たときは消す。

### 8.2 盤面の描画とズーム

- `format.ts`: `formatValue(type, value)`(「9 V」「10 kΩ」「100 µF」。値のない素子は空文字)。
- `board/geometry.ts`: `CELL = 40`(1 マスの px。描画は「ワールド座標」= 拡大率 1 の px)、`boardBounds(cols, rows)`(格子点の外側に 0.75 マスの余白を付けた `Rect`)、`rotatePx`、`contentBounds(board, markers, cols, rows)`(**回路の範囲**。マーカー・端子・配線の端点・値の文字・鍵・マーカーのタグを囲む長方形 + 余白 `FIT_PAD_CELLS` = 1.5 マス。`rail` のマーカーは y だけを含める。最小 `FIT_MIN_CELLS` = 7 マス四方で、`boardBounds` の内側に収める。何もなければ盤全体。回路の左端が x ≤ 3 か何も置いていないときは GND レール左端の接地記号と「GND」も含める)。
- `board/render.ts`: `renderBoard(svg, board, markers, view: BoardView{cols, rows}, movingIds?, switchAt?, stage?)`。svg の中身を毎回作り直す(viewBox は触らない)。
  - `stage` を渡すと置き場所の印と、動かせる固定部品(鍵の印を描かない)・OUT のタグの印(動かせるなら ⠿ `.marker-grip`、動かせないなら鍵 `.marker-lock`。幅 `MARKER_ICON_W`)を描く。渡さない(想定解を見る)と固定部品はすべて鍵、タグに印なし。
  - 盤の範囲に `.board-frame` を最初に描く。要素に `data-part` / `data-wire` / `data-marker` を付けてある。
- スイッチの開け閉めの記号: `symbolShapes(type, params?, rot?, state?: SwitchState)`(`SwitchState = { closed?: boolean; to?: 'a' | 'b' }` は `board/switchState.ts`。省略は開・a で、トレイ・ドラッグの影はこのまま)。`renderBoard(..., movingIds, switchAt?: SwitchAt)` の `SwitchAt = (part) => SwitchState | undefined` で部品ごとの状態を渡し、`updateSwitchSymbols(svg, board, switchAt, changed?)` で記号だけを描き直す。値の文字・鍵の位置は状態によらない。`switchStateAt(part, ctx, t)`(純粋)。画面側は `screens/switchSymbols.ts` の `createSwitchClock(ctx)`(`at` `reset(t)` `set(t, svg, drawn)`)が時刻を持つ。
- `board/labels.ts`: `layoutAnnotations(board, markers, bounds?)`。値の文字と固定部品の鍵の印を、候補を順に試して減点が最も少ないものに置く(同点は前の候補)。減点は 配線・端子・マーカー・先の文字との重なり、ほかの部品の `partBox` との重なり、盤の枠 `bounds`(`boardRect(cols, rows)`)からのはみ出し。`placeCallout` も末尾に `bounds?` を受け取る。`render.ts` と `testerMode.ts` が渡す。`sharedAnnotations(board, markers, bounds?)`(names なしの `layoutAnnotations` を盤・印の配列のオブジェクトと枠の値で覚えたもの。`ReadonlyMap`。`placeCalloutScored` の動かない障害物も同じ覚え。盤・印は作り直して更新する前提で、書き換えて使わない。T268)、`markerTagRect(m, markers)`(OUT などのタグの長方形。ふつうは右上、盤の枠を越えるなら左上)、`railSymbolAt(rail)`(レール左端の外側の接地記号の位置)。
- GND レールの描画: `render.ts` がレールの行に太い線 `.gnd-rail`(`.gnd-rail-line`)を描き、左端の外側に接地記号と「GND」(`.gnd-rail-text`)を 1 つだけ出す。レールの各点には GND 記号も●も描かない。配線中の `.conn-point` はレールの各点にも出る。
- `board/symbols.ts`: 回路図記号(rot 0 の局所座標、端子 a が原点・b が (80, 0)。spdt は common が原点)。文字は回さず、render がワールド座標で置く。
- LED の光(`board/ledGlow.ts`): `tailMean(times, values, fraction = 0.2)`、`ledBrightness(amps)`(0 mA 以下で 0、`LED_FULL_AMPS` = 20 mA 以上で 1、その間は比例)、`ledGlows(board, evaluation, around?)`(LED ごとの `{ id, x, y, level, ox, oy, rot }`。`around = { t, half }` があればその前後の平均(`LED_AROUND_FRACTION` = 0.05 は `screens/boardTime.ts` も使う前後の幅の割合)。評価がない・`issues` がある盤は空)、`renderLedGlows(svg, glows)`(svg の最後の子に `.led-glow-layer`(pointer-events なし)を描き直す。外側のにじみ `.led-glow` と芯 `.led-core`、本体の三角 `.led-glow-body`。形は純粋な `glowShape(level)`)。`play.ts` は `draw` のたびと評価のたびに呼ぶ。電位の層 `potentialLayer` の topLayer は光の層があればその前に入れる。
- `board/viewState.ts`(純粋): `ViewState { scale, x, y }`(x, y は表示領域の左上のワールド座標)、`fitView` `zoomAt` `panBy` `clampView`、`revealRect(view, rect, size, margin)`(T275。拡大率は変えず、rect + margin が入るまで最小だけ動かす。入っていれば同じ view)、`autoPanDelta(pointer, size)`(ドラッグ中の指が表示領域の端から `AUTO_PAN_EDGE_PX` = 32 px 以内のとき、`AUTO_PAN_STEP_PX` = 6 px のパン量を返す)。拡大率は 0.5〜3 倍(`fitView` だけは `FIT_MIN_SCALE` = 0.3 まで縮められる)。
- `board/viewport.ts`: `createViewport(svg, bounds, fitBounds = () => bounds, { fitInsets?() }): Viewport { fit(); panBy(dxPx, dyPx); zoomBy(factor); reveal(rect, margin)(T275。`revealRect` でパン); getView(); onChange(listener) → unsubscribe; destroy() }`。
  - `bounds` は動かせる範囲(`clampView` に渡す)、`fitBounds()` は `fit()` と初期表示が合わせる範囲(play.ts は `contentBounds`)。`fitInsets` は `fitView(bounds, size, insets?)` に渡す除外の余白(play は `.board-corner` の上端より下)。`onChange` はパン・ズーム・表示領域の大きさが変わるたび(ツールバーを置き直すのに使う)。
  - 2 本指のピンチ/ドラッグ、ホイール(**ctrl / ⌘ なしはパン**、ctrl / ⌘ 付きとトラックパッドのピンチは拡大縮小)、中ボタン/スペース + ドラッグ。**1 本指のドラッグは扱わない**(何もない所のパンは interaction が `panBy` で行う)。2 本指・中ボタン・スペース + ドラッグの `pointerdown` では `stopImmediatePropagation` するので、編集用ハンドラは `createViewport` の後に登録する。
- 色は `styles/base.css` の `--part` `--part-fixed` `--wire` `--grid-dot` `--out` `--board-fill` `--board-edge`。盤面の svg は `.board-svg`(`touch-action: none`)。`.board-area` の上に高さ `--tools-h` の帯があり、そこに `.board-tools`(縮小 −・拡大 ＋・「回路に合わせる」`.board-fit`)を置く。svg はその下なので、ボタンは回路に重ならない。
- `state.ts` の `loadReference(store, stageId)` が想定解(固定部品込み)を盤面に読み込む。

### 8.3 部品の配置と編集

- `placement.ts`(純粋): 品物のキー(`ItemKey`)で数える。
  - `availableCount(stage, board, key, save?)`(その品物をあと何個置けるか。save があれば在庫を見て ★ は見ない。キーが不正・allowedValues にない値は 0)、`placedCount(board, type)` / `placedItemCount(board, key)`(固定部品は数えない)、`typeLimitReached(stage, board, type)`。
  - `trayTypes(stage, save?)`(置ける種類のうち上限が 1 以上のもの。自由な面は電池を除く置ける種類のうち、在庫に値が 1 つ以上ある種類)。`trayItems`・`swapOptions` は `trayItems.ts`(8.7)で、`placement.ts` から再 export。`AvailabilityReason` は `ok | stageLimit | inventory`。
  - `snapPlacement(wx, wy)`(部品の中央が点に来る基準点)、`tryPlace(board, stage, key, x, y, save?)` / `tryMove` / `tryRotate`(盤面の外・上限超え・品物切れ・固定部品・重なりなら null)と、理由を返す `placeCheck` / `moveCheck` / `rotateCheck`(`EditResult = {ok: true, board} | {ok: false, reason}`)。`rotateCheck` は回した位置が外・重なりなら、基準点を `ROTATE_SHIFTS`(ずらさない → 距離 1 → 距離 2)の順にずらして置ける最初の位置で回す。
  - `hitPart(board, wx, wy, scale, withFixed?)`: 2 端子の部品は本体だけで端子の上は当たらない。`isBigShaped`(オペアンプ・ゲート・トランス・フォーク形・可変抵抗)は選択の枠 `partBox` の四角全体で当たり、重なれば枠の中心に近い方。端子の点は `pickTarget` が優先し、選択中の大きい部品でも端子から 0.35 マス以内は接続点。固定部品は withFixed が true なら全部、集合なら(`movableFixedPartIds`)そこに入るものだけ。
- `state.ts` の `pushBoard(store, board)`: 編集を履歴に 1 件積む。
- `tray.ts`: `mountTray(el, stage, getBoard, sink: TraySink, ctx): Tray { update(); destroy() }`。`TraySink` は `getArmed(): ItemKey | null` / `setArmed(key)` / `trayDrag(key, phase, x, y)`(interaction が実装)。
  - トレイには**種類のボタンだけ**を並べる(`trayTypes` の順。在庫が変わるたびに求め直す)。まとまりの仲間は `trayGroups` で 1 つのボタンにまとめる(8.7)。
  - 種類のボタンを押すと、`defaultPlaceKey`(最後に使った値が置ければそれ、なければ置ける最小の値)を `setArmed` し、次に盤面をタップした位置へ置く(もう一度押すと解除)。ボタンからのドラッグは指を離した位置へ同じキーで置く。
  - 置けない種類(在庫にない・面の上限)は揺らすだけ。種類がない面は「この面は配線だけで解きます」を出す。
  - **置いた直後の値の選択**: `selection.ts` の `place` が `setLastUsed(key)` のあと、値のある種類で `allSwapCount`(「すべて」に並ぶ押せる値。今の値を含む)が 2 つ以上なら交換ポップアップを開く(実験室・自作の問題は常に。最後に選んだタブで)(`openSwapPopover`、見出し「抵抗の値を選ぶ」)。まとまりの部品は `canSwapFamily`(その面で使える仲間が 2 種類以上)なら種類のチップで開く。部品セットの面は、その種類の `values` が 2 つ以上あれば開く(T258・T264)。値を選ぶと交換して閉じる(履歴は「置く」と「交換」の 2 件)。外のタップ・Esc・✕ は既定の値のまま。
  - 置く・交換(`place`・`openSwap`・`swapSelected`)は `board/selectionSwap.ts` の `createSelectionSwap(deps): { place; openSwap; step; stepReason }`。`step(dir)` は隣の値へ 1 回交換して履歴 1 件(「最後に使った値」も更新)。隣の値は `ui/valueStep.ts` の `stepValueKey(save, stage, board, part, dir)`(交換の「すべて」と同じ並び・★ は見ない。なければ null)。「最後に使った値」は `ui/lastUsed.ts`(アプリを開いている間だけ。`setLastUsed`・まとまりごとの `lastFamilyType(family)`・交換のタブ `lastSwapTab()`)。ツールバーの中身は `board/selectionToolbar.ts`。
- `board/interaction.ts`: `createBoardInteraction({svg, host, store, stage, viewport, draw, onArmedChange}): BoardInteraction`(`TraySink` + `render()` + `destroy()`)。部品の本体をタップで選択、ドラッグで移動(移動中は仮の盤面を `draw` に渡し、離したときに 1 回だけ履歴へ積む。外に出る位置では元のまま)。2 本目の指で 1 本指の操作を取り消す。Delete / Backspace(削除)、R(回転)、Esc(選択解除)のキー操作もある。**createViewport より後に作る**。
  - **ファイルの分け方**: `interaction.ts` は公開の型と `createBoardInteraction`(組み立てと `render`・`setTester`)だけ。`context.ts`(共有する可変の状態 `InteractionCtx`: 選択・`armed`・仮の盤面 `override`・影 `ghost`、と `present()` `render()`)、`gesture.ts`(`createGestures`: ポインタの押下・移動・離す、パン・自動パン・2 本目の指・トレイからのドラッグ。`Gesture` はここだけが持つ)、`selection.ts`(`createSelection`: 選択・ツールバー・案内・置く・回す・消す・キー操作)、`testerMode.ts`(`createTesterMode`: ピンと吹き出し・「2 点の差」)、`overlay.ts`(`drawOverlay`: 選択の枠・選択中の配線・配線のプレビュー・影、と `wirePlan`)。`gesture.ts` から `gestureTypes.ts`(操作の型)・`tapGesture.ts`(`createTapHandler`)・`trayDrag.ts`(`createTrayDrag`)・`autoPan.ts`(`createAutoPan`)を分けてある。
  - **パン**: 接続点・部品の本体の外から 6 px 以上ドラッグすると `Gesture.kind = 'pan'` で `viewport.panBy`(トレイで部品を選択中も同じ。6 px 未満のタップは置く・選択)。部品の移動中・配線中は、指が svg の端から 32 px 以内に入ると 1 フレーム 6 px ずつ自動パンし、パンのたびに仮の盤面・プレビュー線を更新する(`updateDrag`)。
  - **配線はついてこない(T203)**: 部品の移動・回転(ドラッグ・R・ダブルタップ・「回転」)で、端子にあった配線は動かず元の場所に残る。履歴 1 件で元に戻せる。
  - **置けない向きなら回して置く(T206)**: `ui/autoTurn.ts`(純粋)の `placeTurned(board, stage, key, x, y, save?)`・`moveTurned(board, stage, id, x, y, movable?)` は `EditResult & {rot?, turned?}`。まず今の向きで `placeCheck`/`moveCheck`、理由が向きで変わるもの(重なり・盤の外など。上限・品物切れ・置けない種類・固定部品は除く)なら 90°・270°・180° の順に、中心を動かさずに試す。位置はずらさない。`placeCheck` は第 7 引数 `rot`(既定 0)。トレイからのドラッグ(`trayDrag.ts`)・盤の上の移動(`gesture.ts`)・`selection.place` が使う。回しても知らせは出さない。
  - **重なり・ダブルタップ**: 置く位置・移動中の影は、置けない位置で赤(`--danger`)。移動は指を離すと元の位置へ戻る。置けなかった理由と回せない理由は、盤の上端のバナーに一時表示(`.warn`)。部品の本体のダブルタップ(300 ms 以内、同じ部品。`hit.ts` の `isDoubleTap`)で回す。
  - **押した対象**: `hit.ts` の `pickTarget(board, markers, wx, wy, scale, {selectedId, armed, movable?})` → `{kind: 'point'|'part'|'wire'|'none'}`(movable に入った固定部品も部品として当たる)。選択中の部品の本体の上は部品優先。それ以外で接続点と本体の両方に当たるときは、接続点まで 0.35 マス以内なら接続点、そうでなければ部品。
  - **接続の●**: `board/junction.ts` の `junctionDot(p)`(`.junction`)。`render.ts` が `terminalJunctions` の点と配線の分岐に描く。
  - **まとめて選ぶ・消す**: `board/multiSelect.ts`(純粋)に `MultiSelection {parts, wires}`・`selectInRect(board, rect)`(長方形に完全に入った、固定でない部品と配線)・`removeSelection` / `removeWires`・`selectionBounds`・`wiresAlong(board, from, to, scale)`(なぞった間に通った配線)・`pruneSelection`・`rectFromPoints`。
    - `InteractionCtx` に `multi`・`tool: 'select' | 'erase' | null`・`rect`(範囲選択の長方形)・`erasing`。`BoardInteraction` に `setTool(tool)` / `getTool()`、`InteractionOptions` に `onToolChange()`(ツールが内部から切れたとき。play がボタンの見た目を直す)。
    - ジェスチャは `Gesture.kind = 'select'`(何もない所からのドラッグ。「範囲」オン、または PC の Shift 押下)と `'erase'`(離すまでに通った配線を `.wire.erasing` で薄く見せ、離すと 1 回の履歴でまとめて消す)。範囲選択は離すと `ctx.multi` を決め、「範囲」は 1 回でオフに戻る。配線のダブルタップは `connectedWires` の結果を `ctx.multi` にする。トレイの品物を選ぶと「範囲」「消す」はオフ。重ね描きは `.wire.selected`・部品の選択枠・`.select-rect`。
    - **平行移動(T211)**: `board/selectionMove.ts`(純粋)の `moveSelection(board, stage, sel, dx, dy): EditResult`(固定でない選んだ部品と配線を (dx, dy) マスずらす。選んでいない配線は端が部品の端子にあっても動かさない。部品は `insideBoard`・`placementConflict`・`partBoxProblem`、配線は盤の外・`wireBlocked`・`wireBoxProblem` を調べ、最初の理由を返す。(0, 0) は同じ盤面。終わりに `normalizeWires`、id は変えない)。
    - ドラッグは `board/selectionDrag.ts` の `pressOnSelection(board, multi, hit, w, scale)`(押した位置が選んだ部品・配線の上か)・`startSelectionDrag` / `updateSelectionDrag`(置ければ `ctx.override`、置けなければ `ctx.moveGhost`)・`endSelectionDrag(ctx, g, flash)`(置ければ `pushBoard` 1 件、置けなければ元のまま理由をバナーへ)。`Gesture.kind = 'moveSel'`(`press.onSel` からのドラッグ。配線の始まりより先に見る)。自動パンもする。
    - **コピーと貼り付け(T254)**: `board/clipboard.ts`(純粋)の `Clip {parts, wires}`(id・固定の印なし。座標は写したまま)・`copySelection(board, sel): Clip | null`(固定を除く。空なら null)・`copiedText(clip)`・`pasteProblem(board, stage, clip, save?)`(面の上限・使えない種類・allowedValues にない値・在庫にない値の理由。部品セットの面は値が `values` にあることと、種類ごとに「貼る数 ≤ `count` − 盤上」(文は制限のある面と同じ形)。一部だけは貼らず全体を断る)・`pasteClip(board, stage, clip, save?, anchor?): PasteResult`(T275。位置は、基準 `anchor`(前に貼った所の左上。なければコピーした所の左上 `clipOrigin`)から (2, 2) ずらした所を先に試し、だめならそこから近い順(`|dx|+|dy|`・dy・dx。`pasteClipAt` と共通の `nearer`)に盤全体を探す。左上からは探さない。判定は `selectionMove.ts` の `movedProblem(next, stage, partIds, wireIds)` を平行移動と共有。新しい id は `nextPartId`/`nextWireId`、貼ったものを `selection`、外接(格子点)を `bounds: {min, max}` で返す。`bounds.min` が次の基準)。`pasteClipAt(board, stage, clip, at: GridPoint, save?)`(T265。右クリックで貼る。外接の中心 `Math.round((min+max)/2)` を `at` に合わせ、だめなら縦横 2 マス以内のずれを `|dx|+|dy|`・dy・dx の小さい順に試す。遠くへは探さず、置けなければ「ここには貼り付けられません」。面の決まり `pasteProblem` は先に調べ、成功時の返し方は `pasteClip` と共通の内部関数)。`selectionClip.ts` の `pasteAt(at)` が `paste()` と同じ処理で使う(コピーなし・故障・ロック中は何もせず false、断られたら理由を flash)。覚える場所は `ui/lastClip.ts`(`lastClip` / `setLastClip` と、基準の `lastClipAnchor` / `setLastClipAnchor`。コピーし直すと基準はコピーした所へ戻る。アプリを開いている間だけ)。貼れたら(ボタン・Ctrl/⌘+V・右クリックとも)`selectionClip.ts` の `apply` が基準を `bounds.min` に更新し、`viewport.reveal(rect, margin)`(T275。`viewState.ts` の純粋な `revealRect(view, rect, size, margin)`。拡大率は変えず、外接 + 1 マスが入るまで最小だけパン。大きすぎれば左上を合わせる)で、貼ったものが表示の外なら見える所へ動かす。
    - 画面: `board/selectionClip.ts` の `createSelectionClip(ctx, flash, setArmed)` が `copy()` / `paste()`(貼ると貼ったものが `ctx.multi`、履歴 1 件)。`BoardInteraction` に `copy()` / `paste()` / `canPaste()`。ツールバーに「⧉ コピー」(`data-action="copy"`。範囲・プレイヤーの部品・配線。故障の面では出さない)、道具の行に `.board-paste`(`playBoardTools.ts`。コピー前は `disabled`、故障の面では隠す。スマホ幅は 📋 だけ)。キーは `playKeys.ts` の `copy` / `paste`(Ctrl/⌘+C・V。入力欄・シート中・測定中・故障の面は効かない)。
- `board/toolbar.ts`: 選んだ部品・配線のすぐ横のツールバー。8.9。`ToolbarAction.short` はボタンに出す短い文字(「◀ ▶」は「小さく」「大きく」。title・aria-label は `label` のまま)。
- **電源と OUT を動かす**: 動かせる固定部品(`movableFixedPartIds(stage)`)は、プレイヤーの部品と同じくタップで選び、ドラッグで動かし(`moveCheck(…, movable)`)、R・ダブルタップ・「回転」で回す(`rotateCheck(…, movable)`)。履歴に 1 件。削除・交換・調整・範囲選択・消しゴムの対象にはならない。動かせない固定部品は鍵・タップで部品カード。
  - OUT(`movableMarkerLabels(stage)`)は**タグ**のドラッグで動かす(`Gesture.kind = 'marker'`。点のドラッグは配線)。当たり判定は `board/markerHit.ts` の `hitMarkerTag(markers, movable, wx, wy, scale) → label | null`(押した位置にタグがあれば `pickTarget` より先に取る。テスター中・トレイで選択中は見ない)。
  - ドラッグ中は `board/markerDrag.ts` の `startMarkerDrag`・`updateMarkerDrag`(格子に合わせ `markerCheck` が通れば `ctx.override` で OUT だけを動かし(配線は動かさない。T273)、通らなければ `ctx.markerGhost` の赤い破線の影 `.marker-ghost`)・`endMarkerDrag(ctx, g, flash)`(通れば `pushBoard` 1 件、通らなければ理由をバナーへ)。自動パンもする。
- **故障の面**: 盤を編集できない。`gesture.ts` の `locked`(`stage.fault`)で、接続点からの配線・部品のドラッグ・範囲選択・消しゴムを始めない(ドラッグはパン)。
  - 押して当たる固定部品は `board/repair.ts` の `pickableFixedIds(stage)`(ふつうは `movableFixedPartIds`、故障の面は `repairableIds`。gesture と hover の `pickTarget`。テスターのピンも部品の本体から立てられる)。交換できる部品のタップは `fixedTap.ts` の `tapFixedPart` が選び(部品カードは「? 説明」から)、選択の掃除も `selectableForRepair(ctx, part)` を通す。R キー・ダブルタップの回転はしない。
  - トレイは「この面は部品を置きません。…(あと n 回)」の 1 行だけ(`.tray-empty.tray-fault`。0 回なら「(交換できる回数を使い切りました)」。`tray.ts` の `update` が毎回直す)。ヘッダーは ↶ ↷ を hidden にして全消去を「↺ 最初から」(確かめてから `resetFaultRepairs(store)`)にし、Ctrl/⌘+Z・Shift+Z・Y も効かない。交換・戻す・最初からは `replaceBoard` で履歴に積まない。「範囲」「消す」は `createBoardToolButtons(lab, locked)` が隠し、ヒントの「盤に置き場所を出す」は出さない。交換した部品には鍵の位置に小さな「新」の印(`.repaired-badge`、`styles/fault.css`)。テスター・再生・電位の色・電流の札・ヒントはふつうに使える。
- `play.ts` の `draw` は `(board) => void` で、interaction が選択の枠・置く位置の影(`.selection` `.ghost`)を `draw` の後に svg へ重ねる。
- **調整**: ツールバーに「⚙ 調整」(`data-action="adjust"`。adjustable の部品だけ)。押すと `board/adjustPopover.ts` の `openAdjustPopover(opts): { popover; slider }`(`.popover.adjust-popover`)に `valueSlider.ts` のスライダを出す。交換と調整のポップアップは一度に 1 つ(`togglePop`)。
  - スライダの `preview` は `ctx.override = setPartSetting(present, …)` で描き直すだけ、`commit` は override を消して `pushBoard` を 1 回。選択が変わる・値が変わると閉じ、setting が変わったらスライダを合わせる。キーは `[` `]`(Shift で 10 段。`{` `}` も受ける)で 1 回ごとに履歴へ 1 件。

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

### 8.9 選んだ部品のツールバーと画面の配分

- **タイミング**: ツールバーに「⏱ タイミング」(`data-action="timing"`。switch・spdt だけ)。押すと `board/timingPopover.ts` の `openPartTimingPopover`(`.popover.timing-popover`)。
  - 中身は上段が観測時間ぶんの帯 `.timing-strip`(状態ごとの区間 `.timing-seg.state-0/1`)、「最初」の切り替え(`.timing-start`)、切り替えの行 `.timing-flip`(0.1 秒ずつ動き、前後の時刻・0・観測時間を越えない)、「＋ 切り替えを足す」(最大 4 個)。1 回の変更で履歴 1 件。−/＋ の長押しは調整のスライダと同じ(動かしている間は `ctx.override`、離したら 1 件)。
  - 時刻が決まっている面(`isTimingLocked`)・固定部品では同じ帯を読み取り専用で出し「この面では時刻が決まっています」を添える(`timingOfEvents`)。純粋な計算は `board/timingModel.ts`(`segmentsOf` `stepFlip` `canStepFlip` `addFlip` `removeFlip` `setStart` `timingOfEvents`)。固定のスイッチは選択できないので、ツールバーからは開けない。
  - 選択まわりは `selectionPop.ts`(`OpenPop`)・`selectionKeys.ts`(キー操作)。値のある部品を選ぶと、ツールバーに「◀ 小さく」「▶ 大きく」(title は「小さい値へ」「大きい値へ」。交換の次)が出て、端では押せない。キーは `,`(`<`)が小さい値、`.`(`>`)が大きい値、`[` `]` は調整のスライダ。
- `.board-area` の中に重ねるのは、`svg`(いっぱい)と右下の隅 `.board-corner`(ショートの警告 `.short-warning` の下に `.board-tools` = −・＋・「全体」(回路に合わせる)・「テスター」・「オシロ」(`canScope` の面だけ)・「範囲」・「消す」・「📋」)と上端中央の `.board-banner` と、選んだ部品・配線のツールバー `.part-toolbar` だけ。
- 表示の初期位置と「全体」は右下の帯を避ける: `fitView(bounds, size, insets?)`(`FitInsets { top?; right?; bottom?; left? }` の px を除いた範囲の中央に収める)。play は `bottom` = `.board-area` の下端から `.board-corner` の上端まで(ショートの警告が出ていればそれも含む)。
- `board/toolbar.ts`: `createPartToolbar(actions: ToolbarAction[]): PartToolbar { el; show(target | null); place(anchor | null, area, avoid); conceal(on); setExpanded(id, on); side() → 'above' | 'below' | null; destroy() }`。`ToolbarAction { id; icon; label; text?(target); visible(target); disabledReason?(target) → 理由 | null; onClick(target) }` を並べた順にボタン `.tool-btn`(`data-action`)を作る。
  - 並べるもの: `rotate`(↻ 回転。部品だけ。故障の面では出さない)・`repair`(🔧 新品に交換。故障の面の固定部品だけ。交換済みなら「↩ 元の部品に戻す」(押すと `unrepairPart`)、残りが 0 の未交換は押せず理由を出す。`repairHandlers(ctx)`(`board/repair.ts`)が故障の面でだけ入れ、`repairPart` / `unrepairPart` の盤面を `replaceBoard` で置き換える。ツールバーの鍵に交換済みかと使った回数を含む)・`swap`(⇄ 交換。値のある部品だけ。遅延の IC では文字を「⚙ 調整」にし、ポップアップの見出しも「遅延 300 ms を調整」。中身は同じ値の格子。`ToolbarAction` の `text`・`iconOf` で対象ごとに変える)・`adjust`(⚙ 調整)・`delete`(✕ 削除)・`source`(∿ 設定。実験室の信号源だけ。`InteractionOptions.onSourceSettings(partId)`)・`info`(? 説明。固定部品だけ。`InteractionOptions.onPartCard(type)`)。
  - 動かせる固定部品は「回転」「? 説明」だけ(実験室の信号源は「設定」も。`selectionToolbar.ts` の `SelectionToolbarHandlers`)。
  - `ToolbarTarget = {kind:'part', part} | {kind:'wire'} | {kind:'multi', count, wiresOnly}`。`multi` は「✕ 削除(N 個)」(配線だけなら「N 本」)だけを出し、基準は `selectionBounds`。配線を選んだ直後の 330 ms は `.settling`(`pointer-events: none`)にして、ダブルタップの 2 回目がツールバーに当たらないようにする。
- **「範囲」「消す」ボタン**: `.board-tools` に `.board-select`・`.board-erase`(`aria-pressed`。オンは `.on`)。テスター・オシロと合わせて同時にオンになるのは 1 つだけ(`playBoardTools.ts` の `setTester` / `setScope` / `toggleTool`)。
- **オシロ(T257)**: `createBoardToolButtons(lab, locked, withScope)` の `scope`(`.board-scope`、`aria-pressed`、ピンを残してオフなら `.has-pins`。スマホ幅は「∿」だけ)と `scopeClear`(`.scope-clear`「オシロのピンを外す」、ピンがあるときだけ)。どちらも `.tester-group` に入れ(再生の行にもテスターと一緒に移る)、「ピンを外す」2 つは `.pin-clears` にまとめてボタンの真上に浮かせる。`attachBoardTools` の第 5 引数 `onScopeSync`(状態の行の案内)。375 px では道具の行が 8 個になるので、`scope.css` の `max-width: 400px` でボタンを `min-width: 36px`・左右 5 px に細くする。Shift+ドラッグとダブルクリックは「? 操作」の一覧に載せる。
- 位置(`board/toolbarPlace.ts`、純粋): `placeToolbar(anchor, size, area, avoid) → { x; y; side: 'above' | 'below' } | null`。基準(部品は `geometry.partBox(part)` = 選択の枠 `selectionFrame(type)` を回したもの、配線は `wireAnchor(wire)` = 線分の中点)の上に中央をそろえ、上に入らなければ下。左右は内側へずらし、避ける長方形(`.board-corner`・表示中の `.board-banner`)に重なれば横へずらす。基準が表示領域の外なら null(`.offscreen` で隠す)。上・下とも避けられないときは部品の左右に出す。
  - `partAvoidRects(part, markers, view, origin) → Rect[]`(画面 px)が、選んだ部品の枠から 2 マス以内のマーカーのタグと、部品の端子の点(半径 `TERMINAL_AVOID_R` = 12 px)を返し、`selection.ts` が `toolbarAvoid` に足して渡す。`worldRectToScreen(rect, view, origin)` でワールド座標 → `.board-area` の px。
- 置き直すのは、描き直し・`viewport.onChange`・バナーの出し入れのたび。部品の移動中・パン中(`gesture.moving()`)は `.concealed`、`.board-svg.panning` / `.powered`(測定の演出中)の間は CSS で `visibility: hidden`。テスター中は選択がないので出ない。
- `InteractionOptions` に `toolbarAvoid?()`(重ねない要素。play は `[banner.el, corner]`)・`onHint(message | null, warn)`(「盤面をタップして置く」と置けなかった理由・回せない理由。1.6 秒で元に戻る。play は `.board-banner` に出す)。Esc は選択を外す(`clearSelection`)。
- **トレイは出したまま**: 部品・配線を選んでいる間もトレイを出す。トレイの品物を押す(`setArmed(key)`)、またはトレイからドラッグを始めると、部品・配線の選択を外して置く状態にする。
- バナー: 知らせ(支給の知らせ、3 秒)> 盤面の案内(`onHint`)> 盤面の警告(`setAlert(message | null)`、赤。play がゲートの輪の `gateRingWarning` を評価のたびに渡す)> はじめの案内(`setCoach`)。`screens/boardBanner.ts` の `createBoardBanner(): BoardBanner { el; toast(text, ms); setHint(message | null, warn); setAlert(message | null); setCoach(message | null); destroy() }` が `.board-banner` に出す(半透明、`pointer-events: none`、warn で赤 `.warn`)。`.goal` は置き換えない。
