# T313: 単元の途中の位置を保存する

## 目的
単元を一覧へ戻る・再読み込みで離れても、続きのカードから始められるようにする。

## 読むもの
- `docs/spec/3.65-classroom-fixes.md` の「単元の途中の位置の保存」の節だけ
- `docs/arch/game.md` の `SaveData` と `shouldShowIntro` の行、`docs/arch/ui-learn.md` の `screens/learn.ts` の項
- `src/learn/progress.ts`
- `src/ui/state.ts` の `gotoLearn`・`setLearnCard`・`markCardDone`・`finishLesson`・`returnToLesson`
- `src/game/save.ts` の `learned` を読む所、`src/game/progress.ts` の `SaveData` と `shouldShowIntro`
- `src/ui/screens/learn.ts` の `lessonRow`

## 作るもの
- `SaveData.lessonPos?: Record<string, { card: number; done: number[] }>`。`save.ts` は形違いの項目だけ捨てる(`learned` と同じ扱い)。書き出し・読み込みでも残る。
- `src/learn/progress.ts`(純粋。同じ中身なら同じ `save` を返す):
  - `saveLessonPos(save, id, card, done)`: `card` が 0 で `done` が空なら項目を消す
  - `clearLessonPos(save, id)`
  - `lessonStart(save, id, total): { card; done }`: なければ 0 と空。`done` は `total` 未満だけ。`card` は `total − 1` 以下で、最初の未済の番号より大きくしない
- `state.ts`: `gotoLearn` で単元を開くとき `lessonStart` を使う。`setLearnCard`(`card` が枚数未満のとき)・`markCardDone`・`returnToLesson` で保存する。`finishLesson` は 2 回目の修了(コイン 0)でも位置を消す。まとめの画面への `setLearnCard` で書き直さない。
- `screens/learn.ts`: 位置がある単元の行に「途中」(小さい文字。修了の ✓ と並んでよい)。
- `shouldShowIntro`: `lessonPos` があれば出さない。
- テスト: `progress.test.ts`(上の 3 関数)、`state.test.ts`(開き直すと続き・修了で消える・`returnToLesson` で保存)、`save.test.ts`(形違いを捨てる・往復で残る)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー: 第 1 章の最初の単元を 3 枚目まで進めて一覧へ → 行に「途中」→ 開くと 3 枚目。再読み込みしても同じ。最後まで進めると「途中」が消え、開き直すと 1 枚目

## 対象外
単元の面の盤の保存、「最初から」ボタン、「動かす」の選んだ値の保存。

## 文書
`docs/arch/game.md`(`lessonPos`・案内の条件)と `docs/arch/ui-learn.md`(「途中」)を直す。`docs/spec/3.16-learn.md` の「単元の途中の位置は保存しない」を「3.65 で保存するようにした」に直す。`tickets/README.md` の「既知の課題」の「学ぶの進み具合はメモリだけ…」の行を消す。

## 実装メモ
