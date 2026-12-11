# T237: ヒントから開いた単元から、元の面へ戻れるようにする

## 目的
ユーザーの要望(2026-12-05)。パズルの面の「ヒント」の「この面に効く単元」から学ぶへ飛んだとき:
- 単元の画面の左上「←」で、学ぶの一覧ではなく、元のパズルの面へ戻る。
- 単元を終えたまとめにも、「次の単元へ」「一覧へ」に加えて「パズルに戻る」ボタンを出す。

## 読むもの
- `src/ui/screens/hintLessons.ts`(ヒントのシートから `gotoLearn(store, l.id)`。その前に `beforeLeave` で盤面を保存)
- `src/ui/screens/learnLesson.ts`(左上の `back`、まとめの `showSummary` の `nextBtn`・`toList`)
- `src/ui/state.ts` の `LearnState`・`gotoLearn`・`gotoStage`(170 行目で `learn` を引き継ぐ)・`gotoLessonStage`・`returnToLesson`・`gotoStageSelect`、と `src/ui/state.test.ts` の学ぶのテスト
- `docs/arch/ui-lab-learn.md` の 74 行目(`gotoLearn`)と 85 行目(パズルからのつなぎ)

## 作るもの

### 状態
- `LearnState` に、戻る先の面 `returnStage?: number` を足す(ヒントから来たときだけ)。
- `hintLessons` が単元へ行くとき、その面の id を渡して覚える(例 `gotoLearn(store, l.id, undefined, stageId)` か、別の関数 `gotoLessonFromStage(store, lessonId, stageId)`。形は任せる)。
- `returnStage` を保つ場面:
  - 単元の中でカードを進める・もどる(`setLearnCard`・`markCardDone`・`finishLesson`)。
  - 単元の中の「組む」で単元の面へ行って戻る(`gotoLessonStage` → `returnToLesson`。`gotoStage` が `learn` を引き継ぐので、そのまま残るはず)。
  - まとめの「次の単元へ」で次の単元へ進む(次の単元でも ← とまとめから元の面へ戻れる)。
- `returnStage` を消す場面: 学ぶの一覧へ行ったとき(まとめの「一覧へ」・ホームのタブ・見出しの「学ぶ」)、パズルの面や一覧へ戻ったとき。
- 元の面へ戻る関数(例 `returnToStage(store)`): `gotoStage(store, returnStage)` で面を開き直す(盤面は `beforeLeave` で保存済みなので、`gotoStage` が戻す)。`learn` は null にする。
- 純粋な変化を `state.test.ts` でテストする(ヒントから来て覚える・カードと次の単元で保つ・単元の面へ行って戻っても保つ・一覧へ行くと消える・戻ると面が開き learn が null)。

### 単元の画面(`learnLesson.ts`)
- 左上の「←」: `returnStage` があれば元の面へ戻る(`aria-label="パズルへ戻る"`)。なければ今のまま一覧へ(`aria-label="一覧へ"`)。
- まとめ: `returnStage` があれば「パズルに戻る」ボタンを足す。並びは「次の単元へ」「パズルに戻る」「一覧へ」。次の単元がない最後の単元でも出す。ボタンの見た目は既存の `.btn` に合わせ、狭い画面で折り返しても崩れないこと。
- まとめの「これで解ける」の面のボタンは今のまま(押せばその面へ)。

### 文書
- `docs/arch/ui-lab-learn.md` の `gotoLearn` の箇条書きと「パズルからのつなぎ」に、`returnStage` と戻る関数、ボタンを短く足す。

## 受け入れ基準
- [x] `npm run check` が通り、触ったファイルが 400 行以下
- [x] 上の状態の変化のテストがある
- [x] プレビューで確かめる(全開放 `?debug` → 設定の「全開放」):
  - パズルの面(例 面 1)で盤に部品を置き、「ヒント」→「この面に効く単元」で単元を開く。左上「←」で元の面に戻り、置いた部品が残っている
  - もう一度ヒントから単元を開き、最後まで進めてまとめに「次の単元へ」「パズルに戻る」「一覧へ」が出る。「パズルに戻る」で元の面へ戻る
  - ヒントから開いた単元のまとめで「次の単元へ」を押し、次の単元の「←」でも元の面へ戻る
  - ホームの「学ぶ」タブから開いた単元では、「←」は一覧へ戻り、まとめに「パズルに戻る」は出ない
  - スマホ幅(375 px)でまとめのボタンが崩れない(スクショ 1 枚)

## 対象外
- ヒントのシートの見た目、単元の中身
- 再読み込みをまたいで戻る先を覚えること(学ぶの状態はメモリだけ)
- 学ぶの一覧から元の面へ戻るボタン

## 実装メモ
- `gotoLearn` に 4 番目の引数 `returnStage?` を足した(単元を開くときだけ覚え、一覧へ行くと消える)。戻るのは `returnToStage(store)`(`gotoStage` のあと `learn` を null に。先に null にすると一覧が一瞬作られるため)。
- 「これで解ける」から別の面へ行ったときは、従来どおり `gotoStage` が `learn`(`returnStage` 込み)を引き継ぐ。面の画面では使われず、一覧やヒントから学ぶへ行けば作り直されるので害はない。
- `.learn-summary-nav` に `flex-wrap: wrap`。375 px では 3 つとも 1 行に収まった。
- プレビューの確認で dev の保存の面 1 に電池を 1 個置いたまま(盤面の保存)。
