# T58: 盤の初期表示とツールバーの位置

## 目的
- 面に入ったときの表示と「全体」で、盤の左端が切れる。スマホの面 1 では左の数列が見えず、PC の面 30 では GND の記号が「ND」と欠ける。原因は `contentBounds` にある。回路の範囲だけを見て、GND レールの左端の記号と値の文字の広がりを含めていない。
- 部品を置いた直後のツールバー(回転・交換・削除)が OUT のタグに重なって隠す(面 1 で、電池を OUT の左下に置いたとき)。

## 読むもの
- `docs/architecture.md` の 8.2(`contentBounds` `viewport`)・8.9(`toolbarPlace.ts`)
- `src/ui/board/geometry.ts`、`src/ui/board/viewState.ts`、`src/ui/board/toolbarPlace.ts`、`src/ui/board/toolbar.ts`、`src/ui/board/labels.ts`(`markerTagRect` `railSymbolAt` `layoutAnnotations`)、`src/ui/screens/play.ts`(`fitBounds` を渡す所)

## 作るもの
- `contentBounds` の範囲に、次の 3 つを足す。
  - 値の文字と鍵の長方形(`layoutAnnotations` の結果)。
  - マーカーのタグ(`markerTagRect`)。
  - 回路の左端が x ≤ 3 のときは、GND レールの左端の接地記号と「GND」の文字(`railSymbolAt` の周り)。
  - 余白(`FIT_PAD_CELLS`)と最小の大きさは今のまま。盤の外(`boardBounds`)には出さない。
- 何も置いていない面(固定部品とマーカーだけ)の初期表示は、少なくとも OUT と GND レールの左端が両方見える範囲にする。面 1 のスマホで、盤の左の列が切れない。
- ツールバーの避ける長方形(`avoid`)に、次を足す。
  - 選んだ部品の近く(枠から 2 マス以内)のマーカーのタグ。
  - 選んだ部品自身の端子の点(半径 12 px)。端子を隠すと、そこから配線を始められない。
  - 上・下のどちらでも避けられないときは、部品の左右に出す候補を足す。
- テスト。
  - `contentBounds` が面 1〜30 の想定解の文字・タグを含む。
  - 面 1 の空の盤の範囲の左端が、GND の記号より左にある。
  - `placeToolbar` が、近くのタグを避けた位置を返す。

## 受け入れ基準
- [ ] 375×812 で面 1 に入ると、盤の左端の格子点・GND の記号・OUT が見える
- [ ] 1280×800 で面 30 の想定解を読み込んで「全体」を押すと、「GND」の文字が欠けない
- [ ] 面 1 で OUT の左下に電池を置いても、ツールバーが OUT のタグを隠さない
- [ ] `npm run check` が成功する

## 対象外
- 値の文字の置き場所そのもの(T57)
- 拡大率の上限・下限の変更

## 実装メモ
