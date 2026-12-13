# T317: 応用編の章(単元の面 700〜799・一覧の見出し・前提の単元)

## 目的
第 11 章からの「応用編」を置けるようにする。章の `applied`、ワールドを持たない数学の章、単元の面の id 700〜799、一覧の「応用編」の見出し、前提の単元(鍵なし)、ヒントのシートの「応用」の札。章のデータはまだ足さない(T318・T319)。

## 読むもの
- `docs/spec/3.66-learn-applied.md` の「3. 応用編の章」だけ
- `src/learn/types.ts`(`LessonDef`・`ChapterDef`)、`src/learn/chapters.ts`(`lesson`・`parseChapter`・`allChapters`)、`src/learn/stages.ts`(`LESSON_STAGE_ID_MIN/MAX`・`isLessonStageId`)、`src/stages/validate.ts` の `lesson` の id(90 行あたり)
- `src/ui/screens/learn.ts`(`lessonRow`・`chapterSection`・`mountLearn`)、`src/ui/chapterNav.ts`、`src/ui/screens/learnLesson.ts`(最初のカードを出す所)、`src/ui/screens/hintLessons.ts`
- `docs/arch/ui-learn.md` の「状態・画面」

## 作るもの

### 型と検証
- `ChapterDef.applied?: true`。`parseChapter` は `applied` を省略か true で読む。`applied` のときだけ `worlds` が空の配列でよい(基本の章は今までどおり 1 つ以上)。
- `LessonDef.prereq?: string[]`(1〜3 個)。検証: 同じ章か前の章の、**前に並ぶ**単元の id(自分より後ろ・存在しない・重なりは不正)。`parseChapter` の `seen`(それまでに読んだ単元の id)で確かめる。
- 章の並びの検証(新規 `checkChapterOrder(chapters)`。`allChapters` が呼ぶ): 応用編の章のあとに基本の章が来たら不正。章の id は 1 から順に並ぶ(今のデータはそうなっている)。
- 単元の面の id: `isLessonStageId` は 700〜799 と 800〜899。`src/stages/validate.ts` の `lesson` の id も同じ 2 つの範囲(メッセージは「700〜799 か 800〜899」)。範囲の定数は `stages.ts` に `APPLIED_LESSON_STAGE_ID_MIN/MAX`(700・799)を足す。ヒント・保存・記録の判定は `isLessonStageId` を使っているので、それ以外は変えなくてよい(`grep -rn "800\|899" src --include=*.ts` で取り残しを確かめる)。

### 一覧(`learn.ts`・`chapterNav.ts`)
- 最初の `applied` の章の `section.learn-chapter` の前に、`div.learn-part` > `h2.learn-part-head`「応用編」と `p.learn-part-lead`(spec の説明の文)。応用編の章がなければ出さない。
- 章の目次: 応用編の章の項目の `sub` を「応用・単元 N」にする(基本の章は「単元 N」のまま)。
- 単元の行: `prereq` があれば、行の中に `span.learn-prereq`「前提: 11-1・11-3」(`lessonNo` で)。

### 単元の画面(`learnLesson.ts`)
- `prereq` のある単元の 1 枚目のカードの上に `div.learn-prereq-box`: 「先に読むとわかりやすい単元」と、単元ごとの `button.learn-prereq-open`(「11-1 変化の速さ」。修了なら ✓)。押すとその単元を開く(`gotoLearn(store, id)`。いまの `returnStage` は引き継がなくてよい)。読まなくても次のカードへ進める(鍵なし)。

### ヒントのシート(`hintLessons.ts`)
- 応用編の章の単元のボタンに `span.hint-lesson-tag`「応用」を付ける(`chapterOf(id).applied`)。

### CSS
`learn.css` に足す(400 行に近ければ `learnApplied.css` に分ける)。見出し「応用編」は章の見出しより一段目立つ区切り(上に余白と線)。ライトとダークで読める。

## テスト
- 検証(`learn.test.ts` か新規 `appliedChapter.test.ts`。データは JSON の代わりにテストの中の小さなオブジェクトで、単元の面は既存の 800〜899 を使う): `applied: true` と `worlds: []` が通る。基本の章の `worlds: []` は不正。`applied: false`・`'yes'` は不正。`prereq` が前の単元なら通り、自分・後ろ・ない id・重なり・4 個は不正。`checkChapterOrder` は [基本, 基本, 応用, 応用] を通し、[基本, 応用, 基本] を不正にする。
- id: `isLessonStageId` が 700・799・800・899 で true、699・900 で false。`validateStage` は id 705 の `lesson: true` を通し、id 705 で `lesson` なしを不正にする。
- 一覧のモデル(純粋な部分): `chapterNavItems` で `applied` の章の `sub` が「応用・単元 N」。
- 今のデータ(第 1〜10 章)の数・並び・テストは変わらない。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`): 今のデータには応用編がないので、一覧の見た目が変わらないことだけ確かめる。応用編の見出し・前提の行・ヒントの札は、T318 で中身が入ってから見る(この時点のスクショは不要)
- `docs/arch/ui-learn.md` の「状態・画面」に `applied`・`prereq`・`checkChapterOrder`・700〜799・`.learn-part`・`.learn-prereq-box`・`.hint-lesson-tag` を書き足す。`docs/architecture.md` 10 節に、単元の面の id の範囲(700〜799 は応用編、800〜899 は基本)の決まりがあれば直す

## 対象外
第 11・12 章のデータ(T318・T319)、パズルの見出しの「学ぶ」の変更(ワールド 9〜15 の章ができれば、今の仕組みで出る)。

## 実装メモ
- `checkChapterOrder` は `learn/chapters.ts`。id の範囲は `learn/stages.ts` の定数と `stages/validate.ts` の `isLessonRange`(import すると循環するので別に書いた)。
- `learn.test.ts` の「id 700 の lesson は不正」は、700 が単元の面になったので 699 に直した。CSS は `styles/learnApplied.css`。
- 応用編の見出し・前提の行と箱・ヒントの札は、データがないので画面では未確認(T318 で見る)。
