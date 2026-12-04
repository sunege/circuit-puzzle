# T205: 面から一覧に戻ったら、その面の位置を見せる

## 目的
ユーザーの要望(2026-12-04、第 9 回の改善の 1)。面から面の一覧に戻ると、いちばん上に戻される。面 77 から戻ったら、面 77 のカードが見える位置にしてほしい。

## 読むもの
- `src/ui/state.ts` の `gotoStageSelect`(と、それを呼ぶ所。play の戻るボタン・結果シートなど)
- `src/ui/screens/stageSelect.ts`(カードの作り方 `stage-card`。学ぶの章へのスクロール `scrollIntoView` が 119 行目にある)

## 作るもの
- 一覧に戻るとき、直前に遊んでいた面の id を覚える。
  - アプリの状態に `selectFocus?: number`(直前の面の id)を足す。play から `gotoStageSelect` するときに、その面の id を入れる。
  - 実験室から戻ったときは、実験室のカード。自作の問題・学ぶから戻ったときは今までどおり(位置を合わせない)。
- 一覧を描いたあと(`requestAnimationFrame`)、その面のカードを `scrollIntoView({ block: 'center' })` で画面の中ほどに出す。
  - カードに `data-stage-id` を付けて探す。
  - アニメーションはしない(すぐ移る)。
- 使い終わったら `selectFocus` を消す。ホームのタブを切り替えて一覧に来たときは合わせない。
- 状態の変化は純粋な部分をテストする(`state.test.ts`。play から戻ると `selectFocus` に面の id が入る)。
- `docs/arch/ui-board.md` の 8.1(画面の移り方)に 1 行足す。

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビューで、全開放(`?debug` → 設定の「全開放」)にして面 77(id 80)を開き、戻ると面 77 のカードが画面の中ほどに見える。スマホ幅でも PC 幅でも同じ。

## 対象外
- 一覧のスクロール位置そのものを覚えること(戻ったときに、その面のカードを中ほどに出すだけ)

## 実装メモ

- `gotoStageSelect` が play の面 id を `selectFocus` に入れ、一覧の mount で中ほどに出して `clearSelectFocus`。`gotoStage` は状態を作り直すので selectFocus は自然に消える。
- 自作・単元の面・自作プレビューからは入れない。カード(実験室含む)に `data-stage-id`。
