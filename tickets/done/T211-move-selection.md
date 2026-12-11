# T211: 範囲で選んだ部品と配線をドラッグで平行移動する

## 目的
ユーザーの要望(2026-12-04、第 9 回の改善の 8)。範囲で選んだ部品と配線(T61)を、そのままドラッグで平行移動できるようにする。移動先でほかの部品と重なるときは置けなくてよい。

## 読むもの
- `src/ui/board/multiSelect.ts`(`selectInRect`・`MultiSelection`・`removeSelection`)
- `src/ui/board/gesture.ts`(T210 で分けたあと。`select`・`drag` の流れ)、`src/ui/board/selection.ts`・`selectionToolbar.ts`(範囲の選択の状態とツールバー)
- `src/ui/placement.ts` の `moveCheck`・`placementConflict`・`insideBoard`、`src/board/blackBox.ts` の `partBoxProblem`
- `src/board/model.ts` の `normalizeWires`(T203 で、部品を動かしても配線はついてこない)
- `docs/arch/ui-board.md` の 8.3(T61 の段落)

## 作るもの
- 純粋な関数 `moveSelection(board, stage, sel, dx, dy): EditResult` を新しい `src/ui/board/selectionMove.ts` に作る。
  - 動かすもの:
    - `sel.parts` の部品。`selectInRect` は固定部品を選ばないが、念のため固定は動かさない。
    - `sel.wires` の配線。範囲の中に両端があるもの。両端を (dx, dy) ずらす。
  - 選ばれていない配線は、端が選んだ部品の端子にあっても動かさない(T203 と同じ。切れる)。
  - 置けるかの判定は、動かしたあとの盤で、動かした部品ごとに行う。
    - 盤の外に出ない(`insideBoard`)。
    - 動かしていない部品と重ならない(`placementConflict`。GND の行も)。
    - 箱の中に入らない(`partBoxProblem`)。
    - 動かした部品どうしは、もとから重なっていないので調べなくてよい。
  - だめなら理由(最初の 1 つ)を返す。(0, 0) は同じ盤を返す。
  - 終わりに `normalizeWires`。部品と配線の id は変えない。
- ドラッグ:
  - 範囲の選択があるとき、選んだ部品か配線の上で押してドラッグすると、全体を格子単位で動かす。
    - 動かしている間は、動かした盤を仮に描く。置けない位置では薄く(赤く)見せる。
  - 離したとき:
    - 置ければ履歴 1 件で確定する。選択はそのまま、動かしたものに付いていく。
    - 置けなければ元の位置に戻し、理由をトーストで出す。
  - それ以外の所を押したときは、今までどおり(範囲を描き直す・パン・選択を外す)。
  - スマホ(1 本指)でも PC(マウス)でも同じ。2 本指はパン・ズーム。
- テスト `selectionMove.test.ts`:
  - 2 つの部品とその間の配線を選んで (2, 0) 動かすと、全部が 2 マスずれる。
  - 選んでいない配線は元のまま。
  - 動かしていない部品と重なる・盤の外に出るときは失敗し、理由が返る。
  - (0, 0) は同じ参照。
- `docs/arch/ui-board.md` の T61 の段落に書き足す。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] プレビューで、「範囲」で抵抗 2 つと配線を選び、ドラッグすると一緒に動く。ほかの部品に重なる所で離すと元に戻り、トーストが出る。元に戻す 1 回で、動かす前に戻る。スマホ幅でも動かせる。

## 対象外
- 選んだものをキーボードで動かすこと。選んだものを回すこと。コピー

## 実装メモ
- `moveSelection` は `src/ui/board/selectionMove.ts`、ドラッグは `selectionDrag.ts`(`gesture.ts` は 332 行)。置けない位置の影は `ctx.moveGhost`(部品は赤い影・配線は赤い線、盤はそのまま)。
- 仕様への追加: 動かした配線も、盤の外・部品の本体を通る(`wireBlocked`)・箱の中(`wireBoxProblem`)なら置けない。
- 接続点の当たり(画面 22 px)が広く、縮小時は短い配線の真ん中も「点」に当たるため、点の真上(画面 10 px 以内)でなければ選んだ配線・部品の上として全体を動かす(`pressOnSelection`)。点の真上からは今までどおり配線。
- プレビュー(実験室 id 900)で PC・375 幅・touch のポインタで、移動・重なりで戻ってトースト・元に戻す 1 回・2 本目の指で取り消しを確かめた。
