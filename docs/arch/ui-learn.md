# アーキテクチャ 8 節 UI: 学ぶ(8.15)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

### 8.15 学ぶ

#### 状態・画面

- 応用編(T317): `ChapterDef.applied?: true`(第 11 章〜。`worlds` が空でよいのはこの章だけ)、`LessonDef.prereq?: string[]`(前に並ぶ単元の id。1〜3 個)。`learn/chapters.ts` の `checkChapterOrder(chapters)`(章の id は 1 から順・応用編のあとに基本は不正。`allChapters` が呼ぶ)。単元の面の id は 700〜799(応用編。`APPLIED_LESSON_STAGE_ID_MIN/MAX`)と 800〜899。画面: 一覧の最初の応用編の章の前に `div.learn-part`(`h2.learn-part-head`・`p.learn-part-lead`)、目次の `sub` は「応用・単元 N」、行に `span.learn-prereq`、単元の 1 枚目のカードの上に `div.learn-prereq-box`(`button.learn-prereq-open`。鍵はない)、ヒントの単元のボタンに `span.hint-lesson-tag`「応用」。CSS は `styles/learnApplied.css`。
- 応用編の章の一覧: 第 11 章「数学 1: 変化と積み重ね」(`chapter11.json`・`worlds: []`・単元 `c11-*` は `stages` が空・単元の面 700〜703。812・814・843 も図に使う)。
  - 第 12 章「電源アダプタ」(`chapter12.json`・`worlds: [9]`・単元 `c12-*`・単元の面 710〜717・挿し絵 `core-flux`)。ワールド 9 の見出しの「学ぶ」と、id 72〜79 のヒントのシートがここを開く。
  - 第 13 章「数学 2: 交流の数学」(`chapter13.json`・`worlds: []`・単元 `c13-*` は `stages` が空・単元の面 720〜722。第 14・15 章の面 730〜737・740〜747 もここで登録した)。図はフェーザ図・関数のグラフ・周波数特性の図を使う。
  - 第 14 章「オーディオアンプ」(`chapter14.json`・`worlds: [10]`・単元 `c14-*`・単元の面 730〜737)。ワールド 10 の見出しの「学ぶ」と、id 80〜85 のヒントのシートがここを開く。
  - 第 15 章「AM ラジオ」(`chapter15.json`・応用編・`worlds: [11]`・単元 `c15-*`・単元の面 740〜747)。ワールド 11 の見出しの「学ぶ」と、id 86〜91 のヒントのシートがここを開く。
- 状態(`state.ts`): `ScreenId` に `'learn'`。`AppState.learn: LearnState | null`(`{ lessonId: string | null; card; done: number[] }`。`lessonId` が null なら一覧、`card === cards.length` ならまとめ)。
  - `gotoLearn(store, lessonId = null, focusChapter?, returnStage?)`(`play` を捨てて最初のカードから。単元を開くときだけ `returnStage` を `LearnState.returnStage?: number`(ヒントから来た元の面)に覚える。カード・単元の面の行き来では保ち、一覧へ行くと消える。一覧へ行くときは `LearnState.focus?: LearnFocus`(`{ chapter } | { lesson }`)に、`focusChapter` があればその章、単元から戻るなら直前の `lessonId` を入れる。一覧が使ったら `clearLearnFocus`)・`setLearnCard`・`markCardDone`(重ならない)・`finishLesson(store): number`(`applyLearned` で記録して増えたコインを返す。2 回目からは 0)。`gotoStageSelect` は `learn` を null にする。`returnToStage(store)`(`gotoStage(store, returnStage)` で元の面を開き直し、`learn` を null に。`returnStage` がなければ一覧へ)。
- `app.ts` の `screenKey` は `learn:<lessonId ?? 'list'>`(カードの移動では作り直さない)。`screens/homeTabs.ts` の `homeTabs(store, 'puzzle' | 'learn')` → `nav.home-tabs`。`screens/learnLesson.ts` の `mountLesson`(`.learn-progress`・`.learn-body`・`.learn-nav`・`.learn-summary`・`button.learn-stage`)。
- `screens/learn.ts`: `mountLearn`(一覧の画面 `.learn-screen.learn-list-screen` > `div.stage-body` > 章の目次 + `.learn-list` > `section.learn-chapter` > `h2.learn-chapter-head#learn-chapter-N`(題「第 N 章 題 ✓」と `chapterCountText`)・`.learn-chapter-lead`・`div.learn-chapter-body` > `button.learn-lesson[data-lesson-id]`(修了で `.learned`・`.learn-check`))。章はいつも全部見せる(折りたたみなし)。
  - 章の目次は `createSectionNav`(8.11。`aria-label="章の目次"`)。項目は純粋な `ui/chapterNav.ts` の `chapterNavItems(save, chapters)`(`sub` は「単元 N」、`got` は `learnedCount`、`locked` はいつも false)、数と合計は `learnedText`(「修了 12 / 60」)。
  - 来たときの位置: `learn.focus` が `{ chapter }` なら `jump`(見出しを上に)、`{ lesson }` ならその行を `scrollIntoView({ block: 'center' })` してその章を `pin`。なければ一番上。
  - 幅: 一覧は `#app:has(> .learn-list-screen)` で 1100 px(パズルの一覧と同じ)、単元の画面は `.learn-screen` の 720 px。900 px 以上では `.learn-chapter-body` を `repeat(auto-fill, minmax(320px, 1fr))` の 2 列に。`worldLearnTarget(chapters, save)` はワールドの見出しの「学ぶ」の送り先。
- `screens/learnCards.ts`: `renderCard(card, { done, onDone })`(text・choice・number・tweak・build。figure は text・choice・number の先頭に出す)。`screens/learnModel.ts`: 純粋な `counterText`・`progressRatio`・`canAdvance`・`answerText`・`chapterCountText`。
- `screens/learnText.ts` の `inline(text): Node[]`・`blockEl(block)`(`p`・`div.learn-formula`(式の `caption` も `inline` で書式・`$…$` を描く)・`div.learn-point`・`div.learn-warn`)。`src/learn/` の `illust.ts`・`figure.ts`・`richText.ts`・`validate.ts`。
- 「動かす」: `screens/learnTweak.ts` の `tweak(card, ctx)`(`.learn-tweak-options` > `.learn-tweak-option[aria-pressed]`、`.learn-readings`(`.hot`・`.burned`)・`.learn-heat` の札(盤のどの部品でも熱い・焼けたを出す)。選択肢ごとに盤・読み値をメモ化。2 つ試すと済み)。選択肢の `hz`(交流電源の周波数)は 0 より大きく 100000 以下(T327)。波形の図の横軸の目盛り(`ui/learnWavePlace.ts` の `timeTicks(startS, durationS, plot?)`)は上限 6 本で、数字が隣と接するときは減らす。純粋な `screens/learnTweakModel.ts`: `tweakDone`・`heatBadge`・`readingLine`。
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

- `ui/staticBoard.ts` の `staticBoardSvg(stage, board, label)`(操作できない図。`createReferenceSvg` もこれを使い `reference-svg` クラスを足す)。`screens/learnFigure.ts` の `figureEl(figure)`(`.learn-figure`)が circuit・wave・levels・illust・table・symbol・plot・phasor・bode を出す。`fixed` は `withStageFixtures(stage, EMPTY_BOARD)`、`reference` は想定解。
- `learn/types.ts` の `LessonFigure`(図の型の和。`validate.ts`・`chapters.ts`・`learnFigure.ts` が使う)。`learn/figure.ts` の `figureBoard(stage, fig)`(図の盤面。`learnCircuit.ts`・`wave.ts` も使う)・`editParts`(`tweak.ts` も使う)。`learn/richText.ts` の `parseInline`(`learnText.ts` が使う。断片は `{ text, em }` か式の `{ tex, em }`)・`hasPairedEmphasis`(式の外の `**` を数える。`validate.ts` が使う)。`learn/math.ts`(式。T314)の `parseMath(tex): MathNode`(読めなければ `MathError`)・`splitMath(text)`(本文を `$` で分ける)・`mathError(text)`(`rich` が使う)・型 `MathNode`。式の箱の `LessonBlock` は `text` か `tex`(`$` で囲まない)の一方。`learn/validateSymbol.ts` の `symbolFigure`(`validate.ts` が呼ぶ)。`learn/tweak.ts` の `tweakReadings`(`learnTweak.ts` が使う)。
- 図の中の式(T321): `learn/expr.ts`(純粋。表示の数式とは別)の `parseExpr(src): Expr`(読めなければ `ExprError`)・`evalExpr(e, env)`(`t` は `x` と同じ)・`exprNames(e)`(変数 x と params の名前。定数・関数は除く)・`RESERVED_NAMES`。
- 関数のグラフ(T321・T322): `types.ts` の `PlotFigure`(`PlotAxis`・`PlotCurve`・`PlotMark`)、検証は `learn/validatePlot.ts` の `plotFigure`、描く前の計算は純粋な `learn/plot.ts` の `plotData(fig): PlotData`(401 点・範囲・目盛り `Tick`)・`plotSamples`・`piLabel`。
- 関数のグラフの描画(T322): `ui/learnPlot.ts` の `plotFigureEl(fig)`(`figure.learn-figure.learn-plot` > `svg.plot-svg` 320×192・凡例・`figcaption`。印の札は `placeMarkTexts`、横の目盛りの札は重なるときは間引く)と、DOM を使わない `plotFrame`(値 → px)・`plotSegments`・`xTickLabels`。CSS は `styles/learnPlot.css`。
- フェーザ図(T323): `types.ts` の `PhasorFigure`(`PhasorArrow`・`PhasorArc`)、検証は `learn/validatePhasor.ts` の `phasorFigure`、配置は純粋な `learn/phasor.ts` の `phasorLayout(fig): PhasorLayout`(viewBox 280×280・縦横同じ縮尺・札の位置と `box`)・`phasorLabel(fig)`(読み上げ)・`splitSubscript`(`_` のあとは下付き)。
- フェーザ図の描画(T323): `ui/learnPhasor.ts` の `phasorFigureEl(fig)`(`figure.learn-figure.learn-phasor` > `svg.phasor-svg`)。矢印の色は番号で `--out`・`--out-2`・`--out-3`・`--out-4`。CSS は `styles/learnPhasor.css`。
- 周波数特性の図(T324): `types.ts` の `BodeFigure`(`BodeCurve`。係数は降べき)、検証は `learn/validateBode.ts` の `bodeFigure`(`fMax / fMin` は 2〜1e6)、描く前の計算は純粋な `learn/bode.ts` の `bodeResponse(num, den, f)`・`bodeData(fig): BodeData`(241 点・範囲・目盛り `FreqTick`)・`coefValue`・`freqLabel`。
- 周波数特性の図の描画(T324): `ui/learnBode.ts` の `bodeFigureEl(fig)`(`figure.learn-figure.learn-bode` > `svg.bode-svg` 320×192、位相ありは 320×332・凡例・`figcaption`)と、DOM を使わない `bodeFreqLabels`(重ならない横の札を選ぶ)。CSS は `styles/learnBode.css`。
- 数式の描画(T315): `ui/learnMath.ts` の `mathEl(tex, 'inline' | 'block')`(`math.learn-math`。読めない式は `code`)と、DOM を使わない `mathSpec(node): MathSpec`。`screens/learnText.ts` の `inline`・`blockEl` が使う(選択肢の label も `inline`)。CSS は `styles/learn.css` の「数式」(字体・式の箱の横スクロール・選択肢では分数を小さくしない)。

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
- 接線と塗り(T316): `WaveFigure.tangents`(`WaveTangent { probe, t, text? }`、1〜3 個)・`areas`(`WaveArea { probe, from, to, text? }`、1〜2 個)。`probe` は図が描く線の名前。`wave.ts`(純粋)の `waveSlope(data, label, t)`(いちばん近い点の中心差分)・`waveArea(data, label, from, to)`(台形の和)・`sampleAt`・`sliceLine`(線形補間)。描くのは `waveSvg` の `tangents`・`areas`(`line` は線の番号)。枠で切るのは `learnWavePlace.ts` の `clipTangent`、塗りの札は `placeAreaText`、接線の札は `placeMarkTexts` に印の後ろへ続けて渡す。y の範囲は広げない。
