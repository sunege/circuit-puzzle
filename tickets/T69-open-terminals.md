# T69: つながっていない端子の印

## 目的
外れたとき、よくある原因は「端子が何にもつながっていない」こと(配線が端子の 1 マス隣で止まっている、など)。今は見た目で気づきにくく、「出力がほとんど変化していません」の手がかりからは原因が分からない。**つながっていない端子に印を付け、外れたときの手がかりでも知らせる**。

## 読むもの
- `docs/architecture.md` の 5.4(`layout.ts` の `pointInfo` `floatingEnds`)・6(`diagnose.ts`)・8.4(`render.ts` の `.wire-end.floating`)
- `src/board/layout.ts`、`src/ui/board/render.ts`、`src/stages/diagnose.ts`、`src/ui/styles/board.css`

## 作るもの
- `layout.ts` に `openTerminals(board, markers): { partId: string; point: GridPoint }[]`(純粋)。
  - 部品(固定部品も含む)の端子で、その点に他の端子・配線(端点か途中)・マーカー(GND レールを含む)が何もないもの。
  - `pointInfo` の degree と attached から求めてよい。
- `render.ts`: その点に黄色の小さな輪(`.terminal-open`、r = 7、`--warn` 色。なければ base.css に足す)を描く。部品を選んでいる・動かしている間は、動かしている部品の端子には描かない。
- `diagnose`: 不合格の測定で `openTerminals` が 1 つ以上あるとき、手がかりの先頭に「つながっていない端子が N か所あります(黄色の輪)」を入れる(ほかの手がかりは 1 件だけ残す)。`diagnose` の引数に盤面とマーカーが要るなら足す。
- テスト。
  - `openTerminals`: 1 本の抵抗だけの盤で 2 か所、両端を配線でつなぐと 0、端子どうしの共有は 0。
  - `diagnose`: 面 2 の想定解から配線を 1 本抜いた盤で、手がかりの先頭がこの文になる。
- architecture.md の 5.4・6・8.4 に書き足す。

## 受け入れ基準
- [ ] 部品を置いた直後は両端に黄色の輪が出て、配線をつなぐと消える
- [ ] 面 2 で 1 か所つなぎ忘れて出力すると、状態の行に「つながっていない端子が 1 か所あります(黄色の輪)」が出る
- [ ] 30 面の想定解(固定部品込み)では、輪が 1 つも出ない(テスト。Opus が `pointInfo` の degree ≤ 1 の端子を数える試作で、30 面とも 0 を確かめてある)
- [ ] `npm run check` が成功する

## 対象外
- 配線の端点が浮いている印(今の `.wire-end.floating`)の見た目の変更

## 実装メモ
- `openTerminals` は `pointInfo` の degree === 1 の端子。`diagnose` の第 4 引数に測定した盤面を足し、`measureHints` が渡す。
- 動かしている部品は、`interaction.ts` で仮の盤面と確定した盤面の部品の参照が違うものとして求め、`renderBoard` の `movingIds` で輪を省く(選択中だけでは省かない)。
- 30 面の想定解で 0 個のテストを `stages.test.ts` に足した。`--warn` 色を `base.css` に足した(明暗)。
- 面 2 の盤で、ドラッグ中に輪が消えることはスクリーンショットでは確かめていない(コードのみ)。
