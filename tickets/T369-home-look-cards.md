# T369: ホームの配色と面のカード

## 目的
パズルの一覧の配色を「作業マット」に変え、面のカードの緑の枠をなくして、「済んだ面は静かに、つぎの面は目立つ」見た目にする。

## 読むもの
- `docs/spec/3.73-home-look.md` の 1〜3 節
- `docs/spec/3.73-mock/mock.css`(`.card`〜`.tag`、`.star`、末尾の飾りの色)・`mock.ts` の `thumb`・`card`・`star`・`lock`
- `src/ui/screens/stageSelect.ts`・`stageCardParts.ts`・`customList.ts`、`src/ui/thumb.ts` の `stageThumb`
- `src/ui/styles/base.css` の変数、`layout.css` の `.stage-*`、`screens.css` の先頭(サムネイル〜ロック)・`.practice-tag`、`desk.css` の「飾りの絵の色」
- `docs/arch/ui-tools.md` の `.stage-grid` の段落、`docs/arch/ui-shop.md` の「面の一覧まわり」

## 作るもの
- `src/ui/styles/home.css`(新しい。`index.css` の最後で読む): `:root:has(#app > .home-look)` の変数(明・暗)と、ホームだけの見た目。`home-look` は、パズルの一覧と実験室の回路例(`labExamples.ts`)の `.screen` に付ける(学ぶの一覧・ショップは T372)
- `src/game/progress.ts` の純粋な関数 `nextPick(save): number | null`(spec 3 節「つぎの面」)とテスト
- `thumb.ts`: 1 本目の波形の下の塗り `path.thumb-area`(線から 0 まで)。塗るのはクリア済みのカードだけ(CSS)
- `stageCardParts.ts`: 星と錠前の SVG。`starsView` の `aria-label` に「クリア済み」と残りの星を入れる
- カードの並び(波形が上・題・星)。DOM の順は今のまま CSS の `order` で替えてよい。鍵の短い文「22 か 23 をクリア」は `lockText` と別の関数にし、`lockText` は `aria-label` と単元の画面で使い続ける
- `desk.css`: `.di-edge`・`.di-body`・`.di-accent` を `--icon-*` の変数(なければ今の色)にする

## 受け入れ基準
- [ ] `npm run check` が通る。`nextPick` のテスト: 新しいセーブ → 最初の面、練習の面を飛ばして先をクリア → 飛ばした面でなくその先、最後の面までクリアして途中が残る → 途中の面、全部クリア → null
- [ ] プレビュー(PC 幅 1400・ダーク): 緑の枠と丸がなく、つぎの面が 1 枚だけ青い。クリア済みの波形だけが塗られ、鍵の面は灰色の線。スクショ 1 枚
- [ ] ライトとスマホ幅(375)でも読める。題が 2 行の面でカードの星の位置がそろう
- [ ] 波形 2 本の面・包絡線の面・`ripple` の面・自作の問題のカード(「⋯」が押せる)・回路例の画面(★・「見本」「キット」の札・鍵のカード)が崩れない
- [ ] 面を遊ぶ画面・実験室・単元の画面の色が変わっていない(絵の輪郭も)

## 対象外
- ヘッダー・タブ・目次・棚(T370・T371)、学ぶの一覧・ショップ(T372)、字体(T373)。この間、ホームの中で新旧が混ざって見えてよい

## 実装メモ
- 回路例のクリア済みの面も塗る。鍵の文は波形の上の重ねをやめて下の行へ。見本・キットの番号は札(`--home-panel`)のまま残した。
- 鍵の面は、クリア済みの記録があっても塗らない(読み込んだセーブでは両立しうる)。
- カードの CSS は `home.css` にまとめ、`screens.css`・`layout.css` の古い分は消した(T372 で消す対象から外れる)。
- ついでに、自作の問題の「⋯」メニューが次の欄に重なる崩れ(前から)を直した。
