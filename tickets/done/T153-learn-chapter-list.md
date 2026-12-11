# T153: 「学ぶ」の一覧の章を畳む

## 目的
章はこれから第 10 章まで増えます(`docs/learn-roadmap.md`)。一覧が長くなりすぎないように、章を**畳めるように**し、いま進めている章だけを開いておきます。パズルのワールドの見出しの「学ぶ」も、章が複数あるワールド(ワールド 1 は第 1 章と第 2 章)で 1 つにまとめます。

## 読むもの
- `docs/architecture.md` の 8.15(T142 の一覧・T145 の見出しの「学ぶ」)、10「第 11 回」
- `src/ui/screens/learn.ts`(`chapterSection`・`mountList`)・`learnModel.ts`(`chapterCountText`)
- `src/ui/screens/stageSelect.ts` の `learnButton` と `worldSection`
- `src/learn/chapters.ts`(`allChapters`・`chaptersForWorld`)・`progress.ts`(`isLearned`・`learnedCount`)
- `src/ui/styles/learn.css`(`.learn-chapter`・`.stage-world-learn`)

## 作るもの

### 純粋な部分(`src/learn/progress.ts` か `src/ui/screens/learnModel.ts` に。場所は任せる)
- `currentChapterId(chapters, save): number`: 修了していない単元がある最初の章の id。全部修了なら最後の章の id。
- `worldLearnTarget(chapters, save): ChapterDef`: ワールドの章(`chaptersForWorld` の結果)のうち、修了していない単元がある最初の章。全部修了なら最初の章。

### 一覧の章(`learn.ts`)
- 章の見出し(`h2.learn-chapter-head`)を、開け閉めのボタンにする(`button.learn-chapter-toggle`、`aria-expanded`、`aria-controls` で単元の並びを指す。左に ▸ / ▾)。見出しの中身(「第 N 章 題」と「N / M 修了」)は今のまま。
- 閉じた章は、見出し・修了数・`lead` だけを出し、単元の行を隠す。全部修了した章は見出しに ✓ を付ける。
- 最初に開いているのは `currentChapterId` の章だけ。開け閉めは、アプリを開いている間は覚えておく(単元から一覧に戻っても同じ。セーブには入れない。モジュールの変数でよい)。
- 単元のヒントのシートや見出しの「学ぶ」から一覧へ来たときに、目当ての章が閉じていたら開いてからそこへ送る(`learn.ts` に `openChapter(id)` のような入口を足し、`learnButton` から呼ぶ)。

### ワールドの見出しの「学ぶ」(`stageSelect.ts`)
- 章が複数あっても「学ぶ」は 1 つ。押すと `worldLearnTarget` の章を開いて、そこへ送る。`aria-label` は「第 N 章 題 を学ぶ」(送る先の章)。
- 章が 1 つのワールド(ワールド 6 → 第 1 章)は今までどおり。

## テスト
- `currentChapterId`: 何も修了していない → 1。第 1 章の 8 単元を修了 → 2。全部修了 → 最後の章(今は 2)。
- `worldLearnTarget`: ワールド 1 で何も修了していない → 第 1 章。第 1 章を全部修了 → 第 2 章。第 1・2 章を全部修了 → 第 1 章。ワールド 6 → いつも第 1 章。
- 既存のテストがすべて通る。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅)
- [ ] 新しいセーブで「学ぶ」を開くと、第 1 章が開き、第 2 章は見出し・修了数・説明だけ。第 2 章の見出しを押すと開く(キーボードでも開け閉めできる)
- [ ] 単元に入って戻っても、開け閉めの状態がそのまま
- [ ] ワールド 1 の見出しの「学ぶ」は 1 つ。第 1 章が修了していなければ第 1 章へ、修了していれば第 2 章を開いて送る(localStorage のセーブ `circuit-puzzle:save:v1` の `learned` を書き換えて確かめてよい)
- [ ] ワールド 6 の見出しの「学ぶ」は第 1 章へ送る
- [ ] 面 6(id 6「ゆっくり上がる」)のヒントのシートに「2-2 コンデンサ」「2-3 時定数」が出て、押すとその単元が開く
- [ ] `npm run check` が成功する

## 対象外
- 単元の途中の保存(見送り。`docs/learn-roadmap.md`)
- 第 2 章の通しの確認と文書の仕上げ(T154)

## 実装メモ
- 純粋な関数は `learn/progress.ts`(テストは `progress.test.ts`)。開け閉めは `learn.ts` のモジュール変数で、押すと再描画せずその場で切り替える。
- ヒントのシートの単元は直接単元へ送る(一覧を経由しない)ので `openChapter` は呼ばない。
- 画面で確かめた: 新しいセーブで第 1 章だけ開く、開閉、単元から戻っても保持、第 1 章修了で「学ぶ」が第 2 章を開く、スマホ幅の見た目。
- 確かめていない: PC 幅、キーボード操作(button なので標準)、面 6 のヒントのシート(コード未変更)。
