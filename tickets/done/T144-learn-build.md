# T144: 「組む」カード(単元の面を遊ぶ)

## 目的
「組む」カードから、ふつうの面と同じ遊ぶ画面で小さな面(単元の面。id 800〜899)を解けるようにします。合格すると単元の同じカードに戻り、カードが済みます。単元の面は手持ちを使わず(部品は面の `allowedValues` から選ぶ)、クリア・星・コインの記録には入れません。

## 読むもの
- `docs/architecture.md` の 8.1(`gotoStage`・`playHeader`・`playPass`)、8.15(T142・T143)、10「第 9 回: 学ぶ」
- `src/ui/state.ts`(`gotoStage`・`saveBoardNow`・`LearnState`)、`src/ui/screens/learn.ts`(T142・T143)
- `src/ui/screens/playHeader.ts`(戻るボタン・題)、`src/ui/screens/playPass.ts`(`createClearHandler`。自作の試し `CUSTOM_PREVIEW_ID` の流れをまねる)、`src/ui/screens/result.ts`(`ResultOptions`)
- `src/stages/dynamic.ts`(`setDynamicStage`)、`src/learn/stages.ts`(T141)
- `src/game/progress.ts`(`enterStage`・`fitBoardToInventory` が単元の面で手持ちを見ないこと)

## 作るもの

### 遷移(`state.ts`)
- `gotoLessonStage(store, stageId)`: `setDynamicStage(getLessonStage(stageId))` のあと `gotoStage(store, stageId)`。**`AppState.learn` を消さずに残す**(今の `gotoStage` は新しい状態を作り直しているので、`learn` を引き継ぐように直す。`notice` の扱いは今のまま)。
- `returnToLesson(store, solved: boolean)`: `screen: 'learn'`・`play: null`。`solved` なら今のカード(`learn.card`)を `done` に足す。`learn` が null なら `gotoLearn(store)`。
- `saveBoardNow` は単元の面(`isLessonStageId`)の盤面をセーブに入れない。単元の面は入るたびに固定部品だけの盤から始まる。
- `enterStage` が単元の面で支給・記録をしないこと(`debut` がないので今のままのはず。確かめる)。

### 「組む」カード(`learn.ts`)
- `prompt`、固定部品だけの図(T143 の `show: 'fixed'` と同じ)、ボタン「盤で組む」。押すと `gotoLessonStage`。
- 済んだカード(`done` に入っている)は、ボタンの代わりに「できた!」(`.right` の色)と「もう一度組む」(小さなボタン)を出す。済むまで「次へ」は押せない。

### 遊ぶ画面(単元の面のとき)
- ヘッダー(`playHeader.ts`): 題は「練習: <stage.title>」(面の番号は出さない)。戻るボタンは `aria-label`「単元へ戻る」で `returnToLesson(store, false)`。
- 合格(`playPass.ts`): `applyClear` などの記録をせず、結果シートを出す。「次へ」のボタンは「単元にもどる」で `returnToLesson(store, true)`。次の面の予告・全面クリアの一言・ショップへのボタンは出さない(`ResultOptions.onShop` を省けるようにして、省いたらボタンを出さない)。「想定解を見る」は出してよい。
- トレイ: 手持ちによらず、面の `allowedValues` の値がすべて選べる(`isInventoryFree` が T141 で lesson を含むので、そのまま動くはず。確かめる)。ショップに行く導線(手持ち不足の札など)は出ない。
- ヒントのボタンは、ふつうの面と同じ(面の `hints`)。

### 記録
- architecture.md の 8.15 に `gotoLessonStage`・`returnToLesson` と遊ぶ画面の違いを書き足す。10「第 9 回: 学ぶ」の T144 を「実装済み」にする。

## テスト
- `state.test.ts`: `gotoLessonStage` のあと `screen: 'play'` で `learn` が残る。`returnToLesson(store, true)` で `screen: 'learn'`・`done` に今のカード。`false` なら `done` は変わらない。単元の面で `saveBoardNow` してもセーブが変わらない。
- 単元の面で合格しても `save.stages` とコインが変わらない(`playPass` の記録の分岐を純粋な関数にしたならそのテスト)。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅)
- [ ] 1-1 の「組む」→「盤で組む」で、題「練習: 電池を重ねて 3 V」の遊ぶ画面になる。トレイの電池は 1.5 V だけで、2 個まで置ける
- [ ] 電池 2 個を縦に重ねて(下の電池の − を GND の行に)OUT に 3 V を出すと合格し、「単元にもどる」で同じカードに戻って「できた!」・「次へ」が押せる
- [ ] 戻るボタンで単元に戻ると、カードは済んでいない(「次へ」は押せない)
- [ ] 1-2(線 1 本)・1-3(10 kΩ で 0.9 mA)・1-5(2 kΩ で 6 V)・1-6(1 kΩ の並列で 18 mA)の「組む」を解ける
- [ ] 単元の面を解いても、面の一覧の星・コインが変わらない
- [ ] `npm run check` が成功する

## 対象外
- 単元の面の盤面を覚えておくこと
- パズルの画面からのつなぎ(T145)

## 実装メモ
- `gotoStage` は `learn: s.learn` で引き継ぐ(単元以外の面でも残るが、一覧へ戻ると `gotoStageSelect` が消す)。`notice` は今までどおり落とす。
- 合格の記録の分岐を `screens/playPassModel.ts` の `recordClear` に切り出した(試し・単元は記録なし、自作は星だけ)。結果シートは単元の面でコインの行も出さない(`stage.lesson` を custom と同じ扱い)。
- 単元の面ではヘッダーのコインを押せない表示にした(ショップへの導線を出さない、の解釈)。星は結果シートに出る(記録はしない)。
- 「組む」は `learnCards.ts` から `learnBuild.ts` に分け、`CardContext.onBuild` を足した。済んだかは state の `done` だけで決まる。
- プレビューで 1-1・1-2・1-3・1-5・1-6 を盤で組んで合格(スマホ幅と PC 幅)。save.stages は不変。コインの増加は単元の修了(5 枚)だけ。
