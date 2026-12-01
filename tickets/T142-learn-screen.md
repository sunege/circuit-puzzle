# T142: 「学ぶ」の画面(一覧・文・選ぶ・数値のカード)

## 目的
ホームに「パズル | 学ぶ」の切り替えを付け、「学ぶ」で単元の一覧と、単元のカードを 1 枚ずつ進める画面を作ります。このチケットのカードは `text`・`choice`・`number` とまとめの画面です。`tweak`・`build`・図はかりの表示にしておき、T143・T144 で作ります。

## 読むもの
- `docs/architecture.md` の 8 章の初め・8.1(画面の骨格・`AppState`・広い画面)、10「第 9 回: 学ぶ」
- `src/learn/chapters.ts`・`check.ts`・`progress.ts`(T141)
- `src/ui/state.ts`(198 行)、`src/ui/app.ts`、`src/ui/screens/stageSelect.ts`(ヘッダーと一覧)、`src/ui/dom.ts`、`src/ui/coins.ts`
- `src/ui/styles/index.css`(`@import` の順)、`styles/base.css` の変数、`styles/wide.css` の条件

## 作るもの

### 状態と遷移(`state.ts`)
- `ScreenId` に `'learn'` を足す。`AppState` に `learn: LearnState | null` を足す(`createAppStore` は null)。
  - `LearnState { lessonId: string | null; card: number; done: number[] }`。`lessonId` が null なら一覧。`card` は今のカードの番号(0 から。`cards.length` はまとめの画面)。`done` はこの訪問で済んだカードの番号。
- `gotoLearn(store, lessonId: string | null = null)`: `screen: 'learn'`、`play: null`、`learn = { lessonId, card: 0, done: [] }`。
- `setLearnCard(store, card)`・`markCardDone(store, card)`(重ならないように足す)。
- `finishLesson(store): number`: 今の単元を `applyLearned` で記録し、増えたコインを返す。まとめの画面に入ったときに 1 回呼ぶ。
- `gotoStageSelect` は `learn` を null にする。
- `app.ts`: `screenKey` は `learn` なら `learn:<lessonId ?? 'list'>`(カードの移動では作り直さない)、`mountFor` は `mountLearn`。

### ホームの切り替え(`screens/homeTabs.ts`)
- `homeTabs(store, active: 'puzzle' | 'learn'): HTMLElement`。`nav.home-tabs` に 2 つのボタン「パズル」「学ぶ」(押されている方に `aria-current="page"`)。「パズル」は `gotoStageSelect`、「学ぶ」は `gotoLearn(store)`。
- 面の一覧(`stageSelect.ts`)のヘッダーのすぐ下と、学ぶの一覧のヘッダーのすぐ下に置く。高さは 44 px、2 つで横幅を半分ずつ。

### 学ぶの一覧(`screens/learn.ts` の `mountLearn`。`lessonId` が null のとき)
- ヘッダーは面の一覧と同じ(題「回路パズル」・コイン・ショップ・設定)。その下に `homeTabs(store, 'learn')`。
- 章ごとに `section.learn-chapter`: 見出し「第 1 章 電気の基本」と `N / 8 修了`、その下に章の `lead`。
- 単元ごとに 1 行のボタン `.learn-lesson`: 左に番号の丸 `1-3`、題、その下に `lead`(小さく)。修了していれば右に「✓」と `.learned`。押すと `gotoLearn(store, id)`。

### 単元の画面(`lessonId` があるとき)
- ヘッダー: 「←」(一覧へ。`gotoLearn(store)`)、題「1-3 オームの法則」、右に「3 / 7」(今のカード + 1 / カードの数)。ヘッダーの下に細い進み具合の棒(`.learn-progress`。済んだ割合)。
- 本文 `.learn-card`(カード 1 枚)と、下の行 `.learn-nav`: 「もどる」(最初のカードでは出さない)と「次へ」(今のカードが済むまで `disabled`)。「次へ」で次のカード、最後のカードの次はまとめの画面。
- カードの描き方(カードを変えるたびに本文を作り直す。戻ったカードは済んだ状態で出す):
  - **text**: `body` を段落で並べる。出した時点で済み。
  - **choice**: 問いと、選択肢のボタンを縦に並べる。押したら、その選択肢の下に `why` を出す。正解なら `.right`(緑)で済み、ほかの選択肢は押せなくする。不正解なら `.wrong`(赤)で、ほかを選び直せる。
  - **number**: 問い、入力欄(`inputmode="decimal"`)と単位、「答える」ボタン(Enter でも)。`parseNumberInput` が null なら「数を入れてください」。正解なら `explain` を出して済み。不正解なら `hint` を出し、「答えを見る」ボタンを出す。それを押すと答え(「答え: 900 Ω」)と `explain` を出して済み。
  - **tweak**・**build**: このチケットでは `prompt` と「(このカードは準備中)」を出し、出した時点で済み(T143・T144 で置き換える)。
  - `figure` があるカードは、このチケットでは図を出さない(T143)。
- **まとめの画面**: 見出し「まとめ」と `summary` の箇条書き。`finishLesson` で増えたコインがあれば「+5 コイン」。`stages` があれば「これで解ける」と、面ごとのボタン「面 4 電流を流す」(`canPlay` なら `gotoStage`。まだなら押せず、`lockText` の文)。下に「次の単元へ」(`nextLessonId` がなければ出さない)と「一覧へ」。
- 文字の大きさは本文 16 px・行の高さ 1.7。カードの幅は 640 px まで(広い画面でも真ん中にまとめる)。狭い画面は左右 16 px の余白。下の行は画面の下にとどめる(本文が長ければ本文だけスクロール)。

### CSS
- `styles/learn.css` を作り、`index.css` の最後に `@import` する。色は既存の変数(`--accent`・`--surface`・`--border`・`--text-dim` など)。正誤の色は、既存の「一致!」・エラーの色の変数を使う。ダークでも読めること。

### 記録
- architecture.md の 8 章に「8.15 学ぶ(T142)」を足す(状態・遷移の関数・クラス名)。10「第 9 回: 学ぶ」の T142 を「実装済み」にする。

## テスト
- `state.test.ts` に: `gotoLearn` で `screen: 'learn'`・`learn.lessonId`、`markCardDone` が重ならない、`finishLesson` が 1 回目 5・2 回目 0、`gotoStageSelect` で `learn` が null。
- `learnModel`(カードが済んだかの判定などを純粋な関数に分けたなら)のテスト。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅)
- [ ] ホームの上に「パズル | 学ぶ」があり、行き来できる
- [ ] 学ぶの一覧に第 1 章と 8 つの単元が出る
- [ ] 「1-1 電圧と GND」を最初から最後まで進められる: 選ぶの不正解で理由が出て選び直せ、数値で `３` と全角で入れても正解になる。まとめで「+5 コイン」、一覧に戻ると ✓
- [ ] 数値のカードで 2 回間違えても「答えを見る」で先へ進める
- [ ] 同じ単元をもう一度終えても、コインは増えない
- [ ] まとめの「これで解ける」から面へ行ける(解放前の面は押せない)
- [ ] ダークの配色でも正誤の色と文字が読める
- [ ] `npm run check` が成功する

## 対象外
- 図・「動かす」・「組む」のカード(T143・T144)
- パズルの画面から単元へのつなぎ(T145)
- 単元の途中の位置を保存すること(単元に入り直すと最初から)

## 実装メモ
- 画面は `screens/learn.ts`(一覧)・`learnLesson.ts`(カードとまとめ)・`learnCards.ts`(`renderCard(card, {done, onDone})`)・`learnModel.ts`(純粋な小関数)に分けた。T143 は `renderCard` の `figure` と tweak、T144 は build を置き換える。
- 単元の画面のヘッダーにコインは出さない(題と「3 / 7」のみ)。まとめに入るとき `go()` が `finishLesson` を呼び、増えた分は画面のローカル変数 `earned` に持つ(戻って再訪しても +5 は残る)。
- カードの描き直しは store の購読ではなく `show()` を直接呼ぶ。カードの済みだけ store の `learn.done` に置く。戻ったカードは choice は正解選択済み、number は「答え: …」+説明で出す。
- 数値カードの「答えを見る」は 1 回目の不正解から出る。`.learn-next` はまとめの「次の単元へ」にも使っているので、`.learn-nav .learn-next` で区別する。
- `[hidden]` は `display: flex` に負けるので、`.learn-nav[hidden]` に `display: none` を足した。
