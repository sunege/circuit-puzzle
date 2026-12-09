# T265: 何もない所の右クリックで、カーソルの近くに貼る

PC で、盤の何もない所を右クリックしたら、コピーしたもの(T254)をマウスカーソルの近くに貼る(2026-12-09 の要望)。近くに置けなければ「ここには貼り付けられません」と出す。

## 読むもの

- `src/ui/board/clipboard.ts`(`pasteClip`・`pasteProblem`・`placed`・`clipOrigin`)と `clipboard.test.ts`
- `src/ui/board/selectionClip.ts`
- `src/ui/board/eraseGesture.ts` の `rightClickErase`・`attachRightClickErase`
- `src/ui/board/gesture.ts`(`attachRightClickErase` を呼ぶ所と `toWorld`)、`src/ui/board/interaction.ts`(selection の持ち方)
- `src/ui/screens/playBoardTools.ts`(貼り付けボタンの title)、`src/ui/screens/playKeys.ts`(操作の一覧があれば)
- `docs/arch/ui-board.md` の「コピーと貼り付け(T254)」「消しゴムと右クリック」

## 作るもの

1. **`clipboard.ts` に `pasteClipAt(board, stage, clip, at: GridPoint, save?): PasteResult`**(純粋)
   - 面の決まり(`pasteProblem`)を先に調べ、だめならその理由で断る。これは `pasteClip` と同じ。
   - 写したものの外接の中心を、格子点 `at` に合わせる。外接は、部品の端子と配線の端点で取り、中心は `Math.round((min + max) / 2)` で求める。
   - 置ける場所の探し方:
     - まず `at` に合わせた位置を試す。
     - だめなら、そこから縦横とも 2 マス以内のずれ(チェビシェフ距離 ≤ 2)を、近い順に試す。近さは `|dx| + |dy|` が小さい順で、同じなら dy、次に dx の小さい順。
     - 置けるかの調べ方は `pasteClip` と同じ `placed` と `movedProblem` で行い、成功したときの返し方(`normalizeWires`・selection)も同じにする。共通部分は関数に切り出してよい。
   - どこにも置けなければ `{ ok: false, reason: 'ここには貼り付けられません' }` を返す。
2. **`selectionClip.ts` に `pasteAt(at: GridPoint): boolean`** を足す。中身は `paste()` と同じで、`pasteClip` の代わりに `pasteClipAt` を使う。コピーしていない、故障の面、ロック中のときは何もせず false を返す。断られたら、その理由を flash に出す。
3. **右クリック**(`eraseGesture.ts`)
   - `rightClickErase` が「部品・配線を消した」「固定なので消せない(文言)」「何もない」を区別して返すようにする。
   - 「何もない」とき、`attachRightClickErase` の新しい引数のコールバックで `pasteAt` を呼ぶ。格子点は、ワールド座標を `CELL` で割って丸めた点(`Math.round(w.x / CELL)`・`Math.round(w.y / CELL)`)。盤の外なら 0〜cols−1、0〜rows−1 に収める。
   - コピーしていないときは、これまでどおり何もしない(案内も出さない)。
   - マウスだけで動く条件(`lastType === 'mouse'`)と、故障の面で効かない条件はそのまま。タッチの長押しでは貼らない。
   - 渡し方は `gesture.ts` → `interaction.ts` の、既存の selection の流れに合わせる。
4. **案内の文言**
   - 貼り付けボタンの title を「貼り付け (Ctrl/⌘+V。何もない所を右クリックでその場所に)」程度にする。
   - `playKeys.ts` などに操作の一覧(ヘルプ)があれば、そこにも 1 行足す。
5. **テスト**(`clipboard.test.ts`)。`pasteClipAt` について、次の 4 つを確かめる。
   - 空いていれば、外接の中心が `at` に来る。
   - `at` がふさがっていれば、2 マス以内の近い所に置く。
   - 近くが全部ふさがっていれば、`'ここには貼り付けられません'` を返す。遠くに空きがあっても置かない。
   - 面の上限を超えるときは `pasteProblem` の理由が先に返る。
6. **文書**: `docs/arch/ui-board.md` の 2 つの節に、`pasteClipAt` と右クリックの分岐を書き足す。

## 対象外

- 右クリックのメニュー(「貼り付け」を選ぶ形)は作らない。
- タッチ・スマホ幅の操作は変えない。
- Ctrl/⌘+V とボタンの貼る位置は変えない。今のまま、(2, 2) ずらした所を先に試す。

## 受け入れ基準

- `npm run check` が通る。
- PC 幅のプレビューで次のようになる。
  - 部品をコピーして、何もない所を右クリックすると、カーソルの所に貼られて選択の状態になる。
  - 部品の上で右クリックすると、これまでどおり消える。
  - ふさがった所で右クリックすると、「ここには貼り付けられません」と出る。

## 実装メモ

- `rightClickErase` は `{kind: 'erased'|'fixed'|'empty'}` を返す形に変え、`attachRightClickErase` の最後の引数に `pasteAt(at)` を足した(gesture.ts が `selection.pasteAt` を渡す)。
- 格子点への丸めは `eraseGesture.ts` の `nearestGridPoint`。仕様の数値・文言は変更なし。
- 右クリックのヘルプ行(playKeys.ts)と貼り付けボタンの title も更新。プレビュー確認は管理者が行う。
