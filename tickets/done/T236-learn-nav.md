# T236: 学ぶの一覧に章の目次を付け、幅をパズルに合わせる

## 目的
ユーザーの要望(2026-12-05)。
- 「学ぶ」の一覧も、章の折りたたみをやめて、パズルの面の一覧(T235)と同じ目次にする。広い画面では左に縦の目次、狭い画面では上に番号のチップのバー。
- PC 幅では、学ぶの一覧の幅(720 px)がパズルの一覧(1100 px)より狭く、タブを切り替えると違和感がある。学ぶの一覧の幅をパズルに合わせる。

## 読むもの
- `src/ui/screens/learn.ts`(一覧 `mountList`・`chapterSection`・折りたたみの `openChapters` / `openChapter`)
- `src/ui/styles/learn.css` の先頭〜130 行(`#app:has(> .learn-screen)` の 720 px・`.learn-list`・章・単元の行)
- T235 の目次: `src/ui/worldNav.ts`・`src/ui/screens/worldNavView.ts`・`src/ui/styles/worldNav.css`、`src/ui/screens/stageSelect.ts` のつなぎ方(`div.stage-body`・`pin`・`sync`)、`src/ui/styles/layout.css` の `#app:has(> .stage-select)`
- `docs/arch/ui-lab-learn.md` の「状態・画面」と「パズルからのつなぎ」、`docs/arch/ui-graph.md` 8.11 のワールドの目次の箇条書き
- 学ぶの一覧へ来る所: `stageSelect.ts` の `learnButton`、`learnLesson.ts` の「一覧へ」(`gotoLearn(store)` を呼ぶ 3 か所)、`src/ui/state.ts` の `gotoLearn` と 169 行目

## 作るもの

### 目次を章にも使えるようにする
- T235 の目次の DOM(`worldNavView.ts`)を、ワールドにも章にも使える形に分け直す。例: `createSectionNav(list, { ariaLabel, headSelector, idOfHead })` が `render(items, total)` で項目を受け取る。ワールドの目次は今の見た目と動き(T235 の受け入れ基準)をそのまま保つ。
  - 項目の形は共通にしてよい(`{ id; title; sub: '面 1〜8' | '単元 9'; got; total; complete; locked }` と、合計の文)。ワールドの `worldNavItems` はそのまま使う。
  - `activeWorldId` は名前を一般的にしてよい(例 `activeSectionId`)。テストは保つ。
  - CSS のクラス名を共通にするなら(例 `.section-nav`)、ワールドの目次の見た目が変わらないことを確かめる。
- 章の項目は純粋な関数で作り、テストを付ける(例 `chapterNavItems(save, chapters)`)。
  - 1 項目は「番号・題・単元の数・修了の数」。`got` は修了した単元の数、`total` は単元の数(`learnedCount`)。全部修了で `complete`(✓)。
  - 学ぶには鍵がないので、`locked` はいつも false。
  - 目次の上の合計は「修了 12 / 全単元の数」(全章の合計)。

### 学ぶの一覧
- 章の折りたたみをやめる。全部の章の単元をいつも見せる。
  - 見出しはボタンでなく、今の題「第 N 章 題 ✓」と数(`chapterCountText`)を出すだけにする。
  - `openChapters`・`openChapter` と `aria-expanded` / `hidden` の仕組みは消す。`stageSelect.ts` の `learnButton` から `openChapter` の呼び出しを外す。
- 見出しに `id`(目次から探せるもの)を付け、一覧の箱 `.learn-list` と目次を `stage-body` と同じ形の箱に入れる(広い画面は左に縦の目次、狭い画面は上にチップのバー。切り替えは T235 と同じ `@media (min-width: 900px)`)。
- 広い画面では単元の行を 2 列にしてよい(例 `repeat(auto-fill, minmax(320px, 1fr))`)。全体が見渡せることを優先する。狭い画面は今の 1 列。
- 一覧へ来たときの位置:
  - パズルの見出しの「学ぶ」(`learnButton`): その章の見出しが一覧の上に来る位置へ飛び、目次のその章を光らせる(`pin`)。
  - 単元から「一覧へ」で戻ったとき: その単元の行を一覧の中ほどに出し、目次のその章を光らせる(T205 の面の一覧と同じ考え方)。どの単元から戻ったかは状態に持たせる(例 `gotoLearn` で一覧へ行くときに直前の `lessonId` を覚える)。
  - ホームのタブから来たとき: 一番上(パズルの一覧と同じ)。
- 状態を足したら、純粋な部分を `state.test.ts` などでテストする。

### 幅
- 学ぶの一覧の画面の幅の上限をパズルの一覧と同じ 1100 px にする(`#app:has(> .learn-screen)` の 720 px を、一覧のときだけ 1100 px に)。
- 単元のカードの画面(`.learn-lesson-screen`。読む画面)の幅は今のまま変えない。

### 文書
- `docs/arch/ui-lab-learn.md` の「状態・画面」「パズルからのつなぎ」を今の形に直す(折りたたみの記述を消し、目次と戻ったときの位置を足す)。
- `docs/arch/ui-graph.md` 8.11 の目次の箇条書きを、分け直した形に合わせる。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] 章の目次の項目の関数と、状態を足したならその変化のテストがある
- [ ] プレビューで確かめる:
  - PC 幅 1400 px: 「パズル」と「学ぶ」のタブを切り替えても、ヘッダーとタブの幅が変わらない。学ぶの一覧の左に 10 章の縦の目次が出て、第 8 章を押すとその見出しへ飛び、スクロールすると光る項目が追いかける(スクショ 1 枚)
  - スマホ幅(375 px): 学ぶの一覧の上に番号のチップのバーが出る。押すと飛び、画面全体は横に流れない(スクショ 1 枚)
  - パズルの一覧のワールドの見出しの「学ぶ」を押すと、その章の見出しへ飛ぶ
  - 単元を開いて「一覧へ」で戻ると、その単元の行が中ほどに見え、目次がその章を光らせる
  - パズルの面の一覧の目次は T235 のときと同じに見え、同じに動く(PC 幅とスマホ幅で 1 回ずつ見る)
  - 単元のカードの画面の幅は変わっていない

## 対象外
- 単元のカードの画面の見た目、章や単元の中身
- 見出しの貼り付き、URL のハッシュ、キーボードの近道

## 実装メモ
- 目次の DOM は `screens/sectionNavView.ts` の `createSectionNav(list, opts)`、CSS は `styles/sectionNav.css`(クラスは `.section-nav*`、`data-section-id`)に改名。共通の純粋な部分は `ui/sectionNav.ts`(`activeWorldId` → `activeSectionId`、`WorldNavItem.range` → `sub`)。章の項目は `ui/chapterNav.ts`。
- 一覧へ来た位置は `LearnState.focus`(`{ chapter } | { lesson }`)。`gotoLearn(store, null, chapterId)` が章、単元の画面から `gotoLearn(store)` で直前の単元。一覧が使ったら `clearLearnFocus`。
- 一覧の画面は `.learn-screen.learn-list-screen` にして幅 1100 px、単元の画面は 720 px のまま。目次の箱はパズルと同じ `div.stage-body` を使う。
- スマホ幅の章のバーは合計「修了 0 / 60」が先頭にあり、10 章のチップは 1 画面に入りきらない(横に流す)。
- 触ったファイルを 400 行以下にするため、`learn.css`(686 行)を `learnList.css`(タブと一覧)・`learn.css`(単元の画面)・`learnFigure.css`(図・動かす・タイル)に分けた(中身は同じ順)。
