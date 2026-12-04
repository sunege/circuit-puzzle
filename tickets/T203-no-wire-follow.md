# T203: 部品を動かす・回すとき、配線をついてこさせない

## 目的
ユーザーの要望(2026-12-04、第 9 回の改善の 3)。部品を動かすと、端子にあった配線の端だけが一緒に動く。そのため配線が斜めになり、回路が思いがけず崩れる。部品の移動と回転では、配線をその場に残す(切れる。元に戻すで戻せる)。

## 読むもの
- `src/board/model.ts` の `movePart`・`rotatePart`、`src/board/fixed.ts` の `followTerminals`
- `src/board/model.test.ts`(配線がついてくることを確かめているテスト)
- `docs/arch/board.md`(movePart・rotatePart の説明)、`docs/arch/ui-board.md` の 8.3

## 作るもの
- `movePart`・`rotatePart` は配線を変えない(`followTerminals` を呼ばない)。`normalizeWires` はそのまま通してよい。
- 測定点や電源・OUT の印を動かす `src/board/markers.ts` の `followTerminals` は**変えない**(印は素子ではない。対象外)。
- `followTerminals` を使う所がなくなっても関数は残してよい(markers.ts が使う)。
- 配線がついてくることを前提にしたテストを、「配線は元の場所に残る」に書き換える。動かした部品の端子に元の配線の端がもう載っていないことも確かめる。
- 配線がついてくる前提のほかのテスト(`placement.test.ts`・`wiring.test.ts`・面のテストなど)が落ちたら、意図を見て書き換える。面の想定解はもともと部品を動かさないので変わらないはず。
- `docs/arch/board.md` と `docs/arch/ui-board.md` の該当する説明を「配線はついてこない(T203)」に直す。`docs/architecture.md` の 10 節に「部品を動かす・回すとき配線は動かさない(T203)」を 1 行足す。

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビューで、配線をつないだ抵抗を動かすと、配線は元の場所に残る(斜めの線ができない)。回しても同じ。元に戻す 1 回で、動かす前の盤に戻る。

## 対象外
- 印(電源・OUT・測定点)の移動。範囲で選んだものの移動(T211)

## 実装メモ
