# T273: 小さな直し(シートのスクロール・OUT を動かしても配線はそのまま)

2026-12-09 の要望のうち、小さな 2 つを直す。

1. **ステージに初めて出る素子の紹介カード**が、小さなスマホの画面では見切れる。スクロールもできない。
2. **OUT の測定点を動かす**と、そこにつながった配線の端も一緒に動く。測定点だけを動かしたい。

## 読むもの

- `src/ui/styles/sheet.css`(`.sheet-overlay`・`.sheet`・`.sheet-actions`)
- `src/ui/sheet.ts` の `openSheet`
- `src/board/markers.ts` の `moveMarker`
- `src/ui/board/markerDrag.ts`(ドラッグ中の重ね描き)
- `docs/arch/board.md` の 88〜90 行あたり(「`followTerminals` は `markers.ts`(動かした OUT)だけが使う」)
- `docs/arch/ui-board.md` の 96〜97 行あたり(OUT のドラッグ)

## 作るもの

### 1. 下から出るシートを画面の高さに収める

- **原因**: `.sheet` に高さの上限がない。そのため、中身が画面より高いと上が切れ、見る方法がない。
- **直し方**: すべてのシートで、次のようにする。
  - **高さ**: `.sheet` の高さを、画面の高さ(`100dvh`)から上の余白を引いた分までにする。
  - **スクロール**: はみ出した中身は、シートの中でスクロールできるようにする。
  - **ボタン**: 「閉じる」などのボタンの行(`.sheet-actions`)は、シートの下に貼り付けたまま見えるようにする(`position: sticky; bottom: 0` と背景色)。
- **影響**: 紹介カード(`.sheet.part-card`)・設定・ヒントなど、すべてのシートに効く。
  - すでに中だけスクロールするもの(`.hint-body` の 55vh など)は、そのままでよい。
  - 二重のスクロールで使いにくくならないかは、プレビューで確かめる。
- **PC 幅の横に寄せる形**: PC 幅でシートを横に寄せて出す形(`undock` のある形)にも、同じ上限が効くことを確かめる。

### 2. OUT を動かしても配線は動かさない

- **`moveMarker`**: `followTerminals` を呼ばないようにする。測定点の位置(`markerMoves`)だけを変える。
  - 元の点にあった配線は、そのまま残る。
  - `normalizeWires` は通したままでよい。
- **ドラッグ中**: 重ね描き(`markerDrag.ts` の `ctx.override`)も、配線の端を動かさないようにする。
- **`followTerminals` の使い道**: ほかに使う所がなくなったら、消してよい。消すときは、テストと `docs/arch/board.md` の記述も一緒に直す。
- **文書**: `docs/arch/board.md`・`docs/arch/ui-board.md` の該当する行を、「配線は動かさない(T273)」に直す。

## テスト

- `board/markers.test.ts`(なければ近いテスト): OUT の点に配線の端がある盤で `moveMarker` する。配線の端は元の点のまま、`markerMoves` だけが変わる。
- 今の「配線も一緒に動く」テストは、新しい決まりに合わせて直す。

## 受け入れ基準

- `npm run check` が通る。
- プレビューで確かめる。
  - **紹介カード**: スマホ幅(375×600 ほどの低い画面)で、紹介カードの中身を下までスクロールでき、「閉じる」が押せる。
    - 紹介カードは、トレイの「? 説明」でも開ける(`openPartCard`)。デモの波形がある長いカードで確かめる。
  - **OUT**: 実験室で OUT に配線をつないでから、OUT の札をドラッグする。動くのは OUT だけで、配線は元の場所に残る。パズルのステージで OUT を動かせるもの(固定の配線の上でないもの)でも、同じになる。

## 対象外

- 部品を動かしたときの配線の動き(T203 から、もう配線はついてこない)。

## 実装メモ
- `.sheet` に `max-height: calc(100dvh - 24px)`・`overflow-y: auto`、`.sheet-actions` に `position: sticky; bottom: 0` と背景(sheet.css)。375×260 で紹介カードがスクロールでき「閉じる」が下に残るのをプレビューで確認。
- `moveMarker` から `followTerminals` を外し、使い道がなくなったので `fixed.ts` から削除(docs/arch/board.md・ui-board.md も直した)。`markerDrag.ts` は `markerCheck`→`moveMarker` の結果を重ねるだけなので、コードの変更はコメントのみ。
- `fixtures.movable.test.ts` の moveMarker のテストを「配線の端は元の点のまま」に直した(ほかのテストは変更なしで通る)。
- OUT のドラッグを実機で触る確認はしていない(テストと読みで確認)。
