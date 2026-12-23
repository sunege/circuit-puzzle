# アーキテクチャ 8 節 UI: ショップ・部品カード・はじめの案内(8.7・8.12・8.13)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

### 8.7 ショップと ★ の連携

#### 状態と画面のつなぎ

- `state.ts`: `AppState.save` が進行データ、`shopFrom` がショップに来る前の面(一覧から来たなら null)。
  - `createAppStore(save?)`、`updateSave(store, fn)`、`saveBoardNow(store, stageId, board)`、開発用の `addCoins` `resetSave`、デバッグ用の `setUnlockAll`(T79)。
  - `gotoShop(store, from?)`: `from` が今の `play.stageId` なら `play` を残して `screen: 'shop'`、それ以外は `play: null`。
  - `leaveShop(store)`(T80): `play` が残っていて `play.stageId === shopFrom` なら `screen: 'play'` に戻すだけ(盤面・履歴は同じ参照、`granted` は `{}`)。なければ `gotoStage` か一覧へ。
  - `gotoStage` は `enterStage` で支給し、`lastBoard` があれば `fitBoardToStock` を通して復元する(`PlayState.granted` = 支給の内訳、`restored` = 復元したか)。
- `app.ts`: `startApp(root, storage)`。起動時に `loadSave`、`save` が変わるたびに `writeSave`(例外は握りつぶして続行)。`browserStorage()` は localStorage が使えなければ null。
- `play.ts`:
  - ヘッダーのコインは `coins.ts` の `createCoinChip(coins, onClick?)`。onClick があれば `button.coin-chip`(`aria-label`「ショップを開く(N コイン)」)で、押すと `gotoShop(store, stage.id)`。結果シートの `onShop` も同じ。
  - 面から来たショップは戻るボタンの `aria-label` が「面 N に戻る」(実験室は「実験室に戻る」)。測定結果のグラフはショップを往復すると消える。
  - 面に入ると支給のトースト(`granted.ts` の `grantedMessage`、3 秒。同じ種類・同じ個数はまとめる)。
  - 盤面が変わって 500 ms 後に `saveBoardNow`(画面を離れる・`pagehide` では即座。`screens/boardSaver.ts` の `createBoardSaver(store, stageId)`)。
  - クリアの瞬間に `applyClear`(結果シートに `+N コイン`)。復元した盤面が最初からクリア圏内でも結果シートは出さない。

#### トレイ(部品の棚)

- `tray.ts` / `trayButton.ts` / `trayScroll.ts` / `traySymbol.ts`: `mountTray(el, stage, getBoard, sink, { getSave, openCard })`。
  - `.tray-body` > `.tray-scroller` > `.tray-types`(grid)に、種類のボタン `button.tray-type[data-type]`(理由 `.tray-reason`・盤上の数 `.tray-type-count`「1/2」(自由な面は「2 個」)・記号・名前・1 個のコスト `.tray-type-cost`(緑の数字だけ。`showsCost(stage)` の面だけ)。置けないと `data-reason` で薄くする。`aria-pressed` = 選んでいる種類)と、最後に「? 説明」`.tray-help`。個数は出さない。
  - 置く品物は `trayModel.ts` の `defaultPlaceKey(save, stage, board, type, lastUsed?)`(純粋)が決める。トレイに並べる品物は `trayItems.ts`(下)。
  - `REASON_LABEL`(理由の 1 語)は `trayButton.ts` で定義: 面の上限・在庫にない。
  - 「? 説明」は、押してから種類を選ぶ待ちの状態(`.tray-help-msg` に案内)。次に押した種類のカードを開く。どの仲間も置けない種類(在庫にない・面の上限)を押すと揺らすだけ。
- `trayItems.ts`(純粋): `trayItems(save, stage, type)`(トレイ・交換に並べる品物。値の小さい順。部品セットの面は部品セットのその種類の品物 = `kitTypeKeys`(`values` から)、`favoriteItems` は空。実験室・自作の問題は値の候補のすべて、`allowedValues` のある種類は「使える値 ∩ 在庫」、ほかは在庫のすべての値 = `stockKeys`)、`favoriteItems(save, stage, type)`(`trayItems` のうち ★ のもの。値の小さい順)、`isTrayItem(save, stage, key)`、`swapOptions(save, stage, part)`(今の値を除く `ItemKey[]`。値のない種類は null)、`valuesFixedByStage(stage, type)`。`placement.ts` から再 export する。 値を持つ品物を `allowedValues` から並べるとき、電池は `CATALOG.battery.candidates` の値だけにする(実験室が受けるだけの 2.5 V を出さない。T310)。
- `trayModel.ts`(純粋):
  - `initialTrayType(save, stage, board)`(置ける品物がある最初の種類、なければ先頭、種類がなければ null)・`trayTypeReason(save, stage, board, type)`(`AvailabilityReason` = `ok | stageLimit | inventory`)・`tabCountText(stage, board, type)`。`defaultPlaceKey` は最後に使った値 → ★ の値(小さい順で最初に置けるもの)→ `defaultItemKey` → 置ける最初の値(部品セットの面は 最後に使った値(`values` にあるもの)→ `values` の最小)。部品セットの面の右肩は「盤上/`count`」、部品セットにない種類のボタンは出ない。
  - 部品セットの面の交換(置いた直後の「値を選ぶ」も同じ)は単元の面と同じタブなしの 1 段(`lessonSwapKeys`。桁のタブにも分けない `flat`)で `values` を並べ、`swapChoice` は同じ種類の別の値を常に `{ kind: 'swap' }`(「残り」の文は出さない。数は変わらない)で返す。まとまりの種類のチップは、行き先の種類が `count` に達していれば `blocked`(「上限」)。◀ ▶(`stepValueKey`)は `values` の中で隣へ動く。
  - **まとまり**(T120): `TrayGroup { id; family; members }`、`trayGroups(types)`(仲間を 1 つのボタンに。members は `PART_FAMILIES` の順)、`familyMembersInStage`、`defaultFamilyMember(save, stage, board, family, lastUsed?)`(最後に使った種類が置ければそれ、なければ並びで最初に置ける種類、どれもなければ null)、`groupReason`、`groupCountText`。
  - `createTrayButton(group, handlers, showCost)` は名前が `PART_FAMILY_LABELS`、記号・コスト・`data-type` はそのとき置く仲間(置けなければ最初の仲間)、まとまりは `data-family`。長押し・右クリックのカードは置く仲間のもの。
- `trayStockModel.ts`(純粋): `favoriteChipInfo(save, stage, key, current?)`(★ の ON/OFF のトグル `on`・ON は下段に「★」。読めないキー(実験室だけの値)は押せず title「★ を付けられない値です」、パズルで在庫にないものは「未解放」、面で使えない値は薄く、`current` は今の値の「いま」の札)、`partCostText(type)`(「部品代 5 コイン(コストの星の目安)」)。
- `costLine.ts`: `createCostLine(stage): { el; update(board) }`。`.tray` の `.tray-cost` に「いまのコスト 25 / 想定解コスト 15」(`boardCost` と `getTarget(stage).referenceCost`。想定解以下なら `.ok`)。純粋な `costText` も export。`showsCost(stage)`(T179)は単元の面・実験室・ブラックボックスで false(行を作らない)。単元の面ではヘッダーの所持コイン(`PlayHeader.coins`)も null。

#### 面の一覧まわり

- `screens/customList.ts`(T110): `customList(store, host): HTMLElement[]`。一覧の先頭の「自作の問題」の欄(問題が 1 つ以上あるときだけ出す。なければ空の配列。`.custom-section`)。
  - カード(`data-action=custom-play`)は `ui/customPlay.ts` の `playCustomStage(store, key)`(`customStageId` をふり、`setDynamicStage` → `gotoStage`。盤面は保存しない)。
  - 「⋯」(`custom-more`)で URL をコピー(`#stage=`)・ファイルに書き出す(`<題>.stage.json`)・消す(確認つき)。
  - サムネイルと星は `screens/stageCardParts.ts`(`thumbOf`・`starsView`)。
  - ファイルからの読み込みは設定のシートの `screens/customImportSection.ts`(T238)の `customImportSection(store, onSaveChanged?)`(`.custom-import-section`)。`parseStageFile` → `addCustomStage`。成功・失敗(`.error`)は欄の中の `.data-status` に出す。
- `screens/homeHeader.ts`(T239): `homeHeader(store, host): { el; setCoins(n); destroy() }`。パズル・学ぶの一覧に共通のヘッダー(「回路パズル」・コイン・実験室・ショップ・設定。設定の絵は `headerIcon('settings')` の歯車)。
- `screens/introSheet.ts`(T279): はじめての案内。`INTRO_CARDS`(アプリの説明・パズル・学ぶ・実験室の 4 枚。各カードの `targets` = 説明している場所のセレクタ(アプリの説明のカードは空)。そのカードの間だけ host の中の該当要素に `.intro-spot` を付け、暗い幕の手前に出して枠を脈打たせる。押せない。閉じる・次へで外す。パズル = タブ「パズル」、学ぶ = タブ「学ぶ」、実験室 = 実験室のボタンと ⚙)と `openIntroSheet(host, store): { close() }`(カードごとに `openSheet` を開き直す。「次へ」(最後は「はじめる」)・「とばす」・外側のタップ/Esc のどれで閉じても `introSeen` を保存)。`homeHeader` の `showIntroIfNew()` が、`mountStageSelect` で画面を載せた直後に `shouldShowIntro(save)` のときだけ呼ぶ(学ぶのホームからは自動で出さない)。広い画面(`WIDE_QUERY`)ではカードを画面の中ほどに出す(狭い画面は下端のシートのまま)。⚙ のデータのシートの「使い方」(`[data-action="open-intro"]`)でいつでも開き直せる。
- 一覧から来たショップの「←」(`leaveShop` で `shopFrom` が null)は `gotoHome` で来たホームのタブへ戻る。
- `screens/stageSelect.ts`: 面のカードのグリッド。設定のシート(題名「データ」)`screens/dataSheet.ts` の `openDataSheet(host, store): Sheet`(`.sheet.data-sheet`)に、書き出し・読み込み・「自作の問題」の読み込み・「データの消去」(いつでも出す。確認のあと `resetSave` してシートを閉じる。`.wipe-section`)。
  - デバッグの欄は `screens/debugSection.ts` の `debugSection(store, hooks)`(全開放・コイン +1000)。出す条件は純粋な `debugEnabled(search, dev)`(`dev` か、クエリに `debug`)。

#### ショップ画面

- `screens/shop.ts`: ヘッダーと `.shop-body`(スクロール)の 2 段。説明 `.shop-intro`・パネル `.shop-panel`(中に「道具・飾り」の棚)。素子の棚はない(素子は在庫と手持ち)。結果シートに「ショップへ」はなく、入口はヘッダーのコイン・ホームのショップ・机の空き札。
- `valueGrid.ts`(DOM。交換の「すべて」と「★ を編集」で使う): `createValueGrid(opts): ValueGrid { el; update(); select(key | null); destroy() }`。
  - `opts` は `{ type; lab?; selected?; chipInfo(key) => { sub; dim?; disabled?; current?; emphasis?; title?; on? }(`on` があればマスの下段にスイッチと ON/OFF を出し、`aria-pressed` は `on`。`current` と合わせると「いま」の札); onPick(key); detail?(key) => HTMLElement | null }`。
  - 桁のタブ `.vg-decades` / `button.vg-decade`(`decadeTabs(type)`、2 つ以上のときだけ)と値のチップ `.vg-chips` / `button.vg-chip[data-key]`(`.dim` `.current` `.emphasis`、選んだものは `aria-pressed`)。押すと `onPick` だけ呼ぶ(選ぶのは呼び出し側が `select`)。
  - 選んだチップの行の最後の後ろに `.vg-detail`(`grid-column: 1 / -1`)を差し込み、`detail(key)` の要素を入れる。列数はチップの `offsetTop` から数え、ResizeObserver で直す。CSS は `styles/valueGrid.css`。
- `shopModel.ts`(純粋): `decadeTabs(type): { label; values }[]`(抵抗は E24 の 24 個ずつ 5 桁 + 1 MΩ、コンデンサは E6 の 6 個ずつ 4 桁 + 1000 µF、インダクタは 6 個ずつ 4 桁 + 10 H、電池は 1 つ、値のない種類は空)、`decadeIndexOf(type, value)`、`usableInStage(stage, type, value)`(種類の上限 `typeLimitOf` が 0 なら false、値は allowedValues にあるか)。
- **道具・飾りの棚**(T185):
  - パネルは `screens/shopGoods.ts` の `createGoodsShelf(store): { el; render() }`(`.goods-shelf`。見出し「キット」(T286)・「見た目」(`.good-reset`「元の見た目に戻す」)・「道具」・「飾り」)。カード `article.good-card[data-good]` に見本 `svg.good-swatch[data-look]`(キットは小さな絵 `svg.good-kit-swatch`。同じ大きさ。シンセは鍵盤、トレーサーは小さな画面と曲線 `tracerSwatch`・T295、お絵かきは小さな画面と星の線 `penSwatch`・T300)・名前・説明・主ボタン `.good-main`・札 `.good-tag`・`.good-sell`。
  - カードの状態は純粋な `ui/shopGoodsModel.ts` の `goodCardState(save, good): { action: 'buy' | 'use' | 'using' | 'owned'; disabled; label; note; sell; tag }`(全開放で買っていなければ tag「全開放」を付けて売れない)。キット(`kind: 'kit'`。`kit-synth` 1500・`kit-tracer` 1000・`kit-pen` 1000。棚「キット」にこの順)は買えば「持っている」(押せない。売れる)。
- **見た目を当てる**(T185): `ui/looks.ts` の `applyLooks(el, save)` が `activeLook` から `<html>` に `data-board-look`・`data-wire-look` を付け外しする(`app.ts` が起動時と save が変わったときに呼ぶ)。`styles/looks.css` が `.board-svg` の中だけの `--board-fill`・`--board-edge`・`--grid-dot`・`--wire` を上書きする(面のカードのサムネイルにも当たる。グラフ・パネルの `--wire` は変えない)。

#### 作業机の飾り

- 純粋な `ui/deskModel.ts`: `DESK_GOODS`、`deskItems(save): GoodDef[]`(全開放は 8 つ)。
- 絵の部品(`line`・`rect`・`circle`・`fill`・`svgOf`)は `ui/iconShapes.ts`。絵は `ui/deskIcons.ts` の `deskIcon(id): SVGSVGElement`(`svg.desk-icon[data-desk]`。知らない id は Error。色は `styles/desk.css` の `.di-*`)。
- ホームの「パズル」の一覧だけ、`screens/desk.ts` の `createDesk(store, host, scroller): { el; render(save); close(); destroy() }`(`section.desk`、1 段の帯。収まらない分は `.desk-items` の横スクロールで、続きがある端は `ui/trayScroll.ts` の `watchOverflow` が付ける `.more-left` / `.more-right` でぼかす)を一覧のスクロールの箱 `.stage-worlds`(= `scroller`)の先頭に置く。帯は一覧と一緒に流れ、下の縁が棚板(`--home-shelf`)。開いている一言は流れに付いていき、帯が見えなくなると閉じる。
  - 飾りは `button.desk-item`(`aria-label` は名前)で、`.desk-items` の `.desk-shelf.left` / `.right` に分ける。
  - 1 つもなければ `button.desk-empty` の案内で、押すと `gotoShop`。
  - 一覧の両脇が空く PC 幅(`layout.ts` の `DESK_SIDE_QUERY`、`isDeskSide()`・`onDeskSideChange(listener) → unsubscribe`。CSS は `styles/desk.css` の同じ @media)では、`.desk` が `position: fixed` の全画面の格子(`pointer-events: none`)になり、左右の棚を #app の外の両脇に縦に置く(枠なし。`.desk-item` の下の縁が 1 つずつの棚板)。DOM は一覧の箱の中のまま動かさないので、箱に `transform`・`filter`・`contain` を付けないこと(`fixed` の基準が変わって棚がずれる)。
  - **机のキット**(飾りの品物ではなく、回路を含むオマケの入口): 持っているキット(全開放を含む)が、飾りのあとに `button.desk-item.desk-kit[data-action=desk-synth|desk-tracer|desk-pen]` で並ぶ(絵は `deskKitIcon(id)`)。純粋な `DESK_KITS: DeskKit[]`(`{ id; goodId; groupId; label }`)・`deskKits(save)`。押すと `gotoLabExamples(store, groupId)` で回路例のそのキットの欄へ(実験室の盤には触らない)。回路例のキットの欄の見出しにも同じ絵を付ける。
  - 飾りを押すと `openPopover`(`.desk-popover`、題は名前・本文は `fact`)。動く飾り(下)は同じ飾りを続けて押しても閉じず、本文の下の様子の行 `p.desk-state` を書き換える。動かない飾りは今までどおり、もう一度押すと閉じる。ショップの棚のカードの見本は `deskIcon`(`.good-desk-icon`。動かない元の絵)。
- **動く机の飾り**(T301・T302。仕様は `spec/3.62-desk-play.md`):
  - 純粋な `ui/deskPlay.ts`(時刻 `now`(ms)は引数。保存しない、ホームを開いている間だけの状態): `createDeskPlay(now): DeskPlay`(`mug`・`plant`・`iron`・`board`・`tube`・`scope`・`chain`)・`pressDesk(id, play, now, progress): PressResult | null`(`{ event: DeskEvent; line }`。動かない飾りは null)・`deskLine(id, play, now, progress): string | null`(様子の行)・`nextChangeAt(play, now): number | null`(次に見た目が変わる時刻の最小。null ならタイマーを回さない)・`deskView(play, now, progress): DeskView`(絵に当てる状態)。`plantStage(cleared, total)`(0 芽・1 葉 3・2 葉 5・3 つぼみ・4 花)・`plantFacesToNext`・`ironLevel`・`mugHot`・`tubePhase`(off・warm・lit)・`scopeRatio`・`chaining`・`chainSchedule(play, now): ChainStep[]` なども export。`DeskProgress` は `{ cleared; total; stars?; tennisBest?; full? }`(`full` は飾りが全部そろっている)。**飾りを足すときは `DeskPlay` に状態を足し、`PRESSES`・`LINES`・`CHANGES` の表に 1 行ずつ、`DeskView` と `deskView` に見た目の状態を足す。**
  - **テスターで測る**(T303): 純粋な `ui/deskTester.ts` — `TESTER_ID`・`testerReading(play, targetId, now, progress): { value; note } | null`(読むだけ。テスター自身と知らない id は null)・`pressTester(…): { kind: 'on' | 'self' | 'read'; reading? } | null`(null ならふつうの押下。連鎖中は入れない)・`cancelMeasuring(play)`。モードは `DeskPlay.tester.measuring`。`desk.ts` は飾り・キットの押下の最初に見て、測るモードなら相手を動かさず(キットは回路例へ飛ばない)テスターのポップオーバーを書き換える。モード中は `.desk.measuring`(十字のカーソル・トロフィーの長押しも止める)、ポップオーバーが閉じるとモードを抜ける。中身(液晶 `.desk-lcd`)と置き場所(帯は並びの下、両脇の棚は内側の横)は `screens/deskTesterPop.ts`。読みを足す飾り・キットは `READINGS` に 1 行足す。
  - `deskModel.ts` の `clearedProgress(save): { cleared; total; stars }` は、ホームの一覧に並ぶ面(`groupByWorld(allStages())`)のクリア数と全部の数・星の合計(植物の段・トロフィーの数に使う)。
  - **連鎖**(T302): `full` でトロフィーを押すと `chain-start`。`pressDesk` はその場で各飾りの状態を元に戻し(マグは連鎖の終わりに満たした扱い)、連鎖の間はどれを押しても `chain-busy`(画面は何もしない)。順と時刻は純粋な `ui/deskChain.ts`(`CHAIN_ORDER` = GOODS の順・`CHAIN_STEP_MS` 350・`CHAIN_MS`・`chainSteps`)。`desk.ts` が番の時刻に `anims.get(id).chain(残り ms)` と `chainSound(id)` を呼び、終わったら `syncAll` してトロフィーの一言(「連鎖！」)を出す。連鎖の間は `.desk.chaining`。
  - 絵の動きは `screens/deskAnim.ts` の `createItemAnim(id, btn): ItemAnim | null`(`sync(view)`・`play(event, view)`・`chain(ms)`・`consumeHold?()`(トロフィーの長押しのあとの click を押下にしない)・`destroy()`。型と `kick`・`flash` は `deskAnimParts.ts`、テスター・真空管・オシロ・トロフィーは `deskAnimMore.ts`、紙吹雪は `deskConfetti.ts`、CSS は `styles/deskPlayMore.css`。オシロのリサジューは `deskIcons.ts` の `lissajousPath` を rAF で描く)。動きは `styles/deskPlay.css`(`.a-*` の class を `kick` で付け直す。ボタンの中の重ねる層 `span.desk-fx`(`pointer-events: none`)にしずく・煙。動きを減らす設定では色だけ)。**机のボタンの絵だけが動き、`deskIcon` 自体(ショップの見本)は動かない**(動かす部分の目印は `dp-*` の class と `data-part`・`data-slot`)。植物は `deskPlantIcon(stage)` で段の絵に差し替える。
  - 音は `ui/deskSound.ts` の `createDeskSound(): DeskSound`(`play(name, arg?)`・`stop(name)`(鳴り続ける hum を止める)・`setMuted`(鳴っている音も消える)・`close`。`DeskSoundName` = sip・pour・water・sizzle・led・hum・crunch・beep・chime・pong・tock・whiff・point。最初に鳴らすときに AudioContext を作り、消音なら作らない。ゲイン `DESK_GAIN` 0.15)と、押した結果から音を決める `soundForEvent(event, view)`。新しい音は `DeskSoundName` と `VOICES` に足す。
  - **オシロでテニス**(T304): オシロのポップオーバーの `button.desk-tennis[data-action=desk-tennis]`(「🎾 テニスで遊ぶ」)を押すとポップオーバーを閉じて開く。純粋な `ui/tennisModel.ts` — `createTennis(server = 'cpu'): TennisState`・`step(state, dt, rng): TennisEvent[]`(中で 1/120 s に刻む。rng は 0 以上 1 未満で、サーブの狙いとコンピュータの打ち損じ・返す先に使う)・`hit(state): TennisEvent[]`(自分が打つ。ラリー中に打てなければ `whiff`、サーブ待ち・試合後は空)・`cpuMissChance(rally, speed)`・`playerShot(ball)`・`launchTo`・`landingX`。座標は幅 −1〜1(左が自分、ネット x = 0)・高さ 0〜1。`TennisEvent` は serve・hit・bounce・whiff・net・point(by, reason)・over。ルール(自分の側 2 回はねる・端から出る・ネット・自分のコートで先にはねる・コンピュータの打ち損じ(外へ落ちる球は見送る)・5 点先取・サーブは失点した側で 1 s 後に自動・最初はコンピュータ)は全部ここ。ラリーは打った回数(サーブは数えない)。画面は `screens/tennis.ts` の `openTennis({ store, sound, onClose? }): { close() }`(`body` に `div.tennis-overlay[role=dialog]` を重ね、rAF で回す。押す・スペースで打つ、× と Esc で閉じる、`visibilitychange` で止める。最長ラリーは点が入るたびと閉じるときに `recordTennisBest` で保存)と、絵の `screens/tennisDraw.ts`(`createPainter(ctx)`。毎フレーム薄い黒で塗り重ねて残像)、CSS は `styles/tennis.css`。音は `deskSound.ts` の `tennisSound(event)`。`desk.ts` が持つ `DeskSound` を渡すので 🔇 に従い、机を離れると閉じる。
  - 時間で変わる分は `desk.ts` が `nextChangeAt` の時刻に 1 回だけ `setTimeout` で見直す(動きがなければ回さない)。`destroy` でタイマー・音・動きを止める。
  - 右端の `.desk-meta`(`button.desk-mute`。絵は `deskIcons.ts` の `speakerIcon(muted)`(音波 / 赤い ×)、`aria-label` は「効果音を消す」/「効果音を出す」、飾りが 0 のとき `hidden`)。押すと `setDeskMuted` で保存(`SaveData.desk.muted`)。

#### 回路の電卓

- 純粋な `ui/calcModel.ts`(入出力は SI の基本単位): `divider(vin, r1, r2)`(R1 が上)・`combine(r1, r2): { series; parallel }`・`timeConstant(r, c): { tau; t63; settle }`(settle = 5τ)・`lcPeriod(l, c): { period; freq }`・`ledResistor(v, vf, i): { r; power } | null`(`v ≤ vf`・0 以下は null)・`formatSi(x, unit)`(有効数字 3 桁。数でなければ「—」)。
- 画面の定義 `CALC_TABS: CalcTab[]`(`{ id: 'divider' | 'combine' | 'tau' | 'lc' | 'led'; title; fields: CalcField[]; formula; compute }`)・`UNIT_SCALES`・`fieldValue`・`calcResult(tab, inputs): CalcRow[] | string`(読めない入力は理由の文)。
- シートは `screens/calcSheet.ts` の `openCalc(host, memory): Sheet`(`.sheet.calc`。`.calc-tab`・`input.calc-num`・`select.calc-unit`・`.calc-result`・`.calc-formula`)。`createCalcMemory()` の `CalcMemory` は play 画面のローカルで、セーブしない。

#### そのほか

- `screens/result.ts`: `ResultOptions` の `coinsEarned`・`onShop`(「ショップへ」)・`finale?: string | null`(先頭に `.result-finale`)。`finaleText(isLast, clearedBefore, clearedAfter, stageCount)` は、このクリアで全面がそろった回だけ「全 N 面クリア! おめでとうございます」、最後の面で残りがあれば「最後の面をクリア! まだクリアしていない面が N 面あります」、ほかは null。`isLast` は play が `nextStageId(stage.id) === null` で決める(最後の面は「一覧へ」)。「次の面へ」の行き先は `nextStageId`。

### 8.12 部品カードと次の面の予告

- `partCards.ts`(純粋): `PART_CARDS: Record<PartType, PartCard>`(`{ lead, points[], demo? }`)。論理ゲートとラッチのカードは `partCardLogic.ts` の `LOGIC_CARDS`。カードの中の上線つきの文字(S̄ など。U+0304)は、`ui/overbar.ts` の `drawOverbars(root)` が `span.overbar`(CSS の上線)に置き換える(合成文字のままだと上線が右へずれて見える)。
  - `DemoSpec = { netlist, durationS, dt?, probe, ref?, caption }`(`ref` は同じ目盛りで薄い線 `.card-demo-ref` で重ねる 2 本目)。波形は `demoSeries(demo, n?, probe?)` が `simulate` でその場で解く。
  - `debutCardTypes(granted, stageId)` は支給のうち `PART_DEBUT_STAGE` がこの面の種類(支給の順)。2 種類以上の面(id 149)は、カードを閉じるたびに次を開く(`openPartCard` の `onClose` は利用者が閉じたときだけ呼ぶ)。`nextPreview(stageId)` は `{ id, no, title, newPart }`(`no` は表示の番号。最後の面は null)。
- `screens/partCard.ts`: `openPartCard(host, type, onClose?): Sheet`(`.sheet.part-card`。見出しは記号 + 部品名、lead・箇条書き・デモの波形 `.card-demo`、その下にデータ)。
- **簡易データシート**(T122): `partSpecs.ts`(純粋)の `PART_SPECS: Partial<Record<PartType, PartSpec>>`(`{ rows: SpecRow[], curve?: SpecCurve, real? }`。値の文字は `sim/stamps.ts` と `BURN_LIMITS` の定数から作る)・`ohmsText(ohms)`。`screens/specView.ts` の `specView(spec): HTMLElement[]`(`.card-spec` の表・`.card-curve`・`.card-real`)。
- 開く場所: 初登場の面に入ったとき(`play.ts`)、トレイの「? 説明」(`TrayContext.openCard(type)`)、動かせない固定部品の本体のタップ(`InteractionOptions.onFixedPartTap`。`board/fixedTap.ts` の `tapFixedPart`)、動かせる固定部品のツールバーの「? 説明」(`InteractionOptions.onPartCard`)。
- `ResultOptions.next`(`NextPreview | null`)があると、結果シートの「実は…」の下に「次は: 面 N『題名』」と、新しい部品があれば「新しい部品: 名前」(`.result-next`)。

### 8.13 はじめの案内

- `coach.ts`(純粋): `coachStep(stage, board, markers, ran = false): 'place' | 'wire' | 'run' | null`(`stage.coach` のない面・出力済みは null。電池が盤になければ place、`boardToNetlist` の節点で + が OUT・− が GND につながっていなければ wire、つながれば run)・`coachWire(stage, board, markers): { from, to } | null`・`coachPlan(board, wire)`(部品の本体を通らない向きの `planWire`)。
- `screens/coachController.ts`: `createCoach(opts, enabled): { update(state?) }`。`enabled` は面 1 をクリアしていないとき。
  - バナーの `setCoach`(知らせ・盤面の案内より弱い)、`.graph-run.coach`(run のとき光る)、盤の svg 末尾の `.coach-layer`(wire のとき点線・矢印・`.coach-finger`。reduced-motion では動かさず始点に置く)。
  - 部品を選んでいる間・配線中・測定の演出中は外す。
- `InteractionOptions.onRendered({ armed, wiring })`(描き終えるたびに案内を更新)、`onMoving(moving)`(ドラッグ中だけ true。評価を休ませる)、`MeasureControllerOptions.onChange()`(「出力」を押したとき)、`MeasureController.hasRun()`(この画面で一度でも出力したか)。
