# T146: カードの見出し・書式と、新しい形式の読み込み

## 目的
「学ぶ」のカードにメリハリを付けます。カードごとの見出し、文の中の強調(`**語**`)、式の箱・ポイント・注意のブロックを作り、新しい形式(図の 3 種類・吹き出し・選択肢の図)を読み込めるようにします。中身は Opus が書き直して `src/learn/data/next/chapter1.json` と `src/learn/illust/*.svg` に置いてあります。このチケットで `data/chapter1.json` をそれに置き換えます。図のうち、このチケットで描くのは回路の図(今までどおりの見た目に `set`・`remove` を当てたもの)だけです。高さの図・挿し絵・数値の重ね・選択肢の図は T147〜T149 で作ります。

## 読むもの
- `docs/architecture.md` の 10「第 10 回: 学ぶの図とメリハリ」(**型はここに書いてある**)、10「第 9 回: 学ぶ」、8.15
- `src/learn/data/next/chapter1.json`(新しい中身)、`src/learn/illust/`(ファイル名だけ)
- `src/learn/types.ts`・`chapters.ts`・`tweak.ts`・`learn.test.ts`
- `src/ui/screens/learnCards.ts`・`learnFigure.ts`・`learnTweak.ts`・`learnBuild.ts`・`learnLesson.ts`(まとめ)、`src/ui/styles/learn.css`、`src/ui/styles/base.css` の変数

## 作るもの

### 型と検証(`src/learn/`)
- `types.ts` を architecture.md の型に入れ替える。
- `illust.ts`(純粋。文字列だけ): `import.meta.glob('./illust/*.svg', { query: '?raw', import: 'default', eager: true })` で読み、`illustNames(): string[]`(ファイル名から `.svg` を除いたもの)と `illustSvg(name): string`(なければ Error)。
- `figure.ts`(純粋): `figureBoard(stage, fig: CircuitFigure): BoardState`。`show: 'fixed'` は `withStageFixtures(stage, EMPTY_BOARD)`、`'reference'` は `withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires)`。そのあと `remove` の部品を外し(配線は残す)、`set` の値を入れる。`tweakBoard` もこの外し方・値の入れ方を共有する(振る舞いは今のまま)。
- `richText.ts`(純粋): `parseInline(text): { text: string; em: boolean }[]`(`**` で区切る。空の断片は出さない)、`hasPairedEmphasis(text): boolean`(`**` が偶数個)。
- `parseChapter` に足す検証(不正なら今までどおり `単元の定義が不正です: <場所> <理由>`):
  - どのカードにも `title`(空でなく 24 文字まで)。
  - `body` の各要素は文字列(空でない)か、`formula`(`text` が空でない、`caption` は省略か空でない)・`point`・`warn`(`text` が空でない)。
  - 強調を使える文字列(architecture.md の一覧)で `**` が対になっていること。
  - 図: `circuit` は `stage` が単元の面、`show` が `'fixed'` か `'reference'`。`set`・`remove`・`highlight`・吹き出しの `part` は、その盤(`show` に応じた盤)にある部品の id。`set` の値は 0 より大きい有限の数で、固定でない部品なら面の `allowedValues` のその種類に入っていること。`highlight` は `remove` した部品を含まない。`callouts` は 1〜3 個で、`part`・`marker`・(`x` と `y`)のどれか 1 つだけ。`marker` は面の印の名前、`x`・`y` は盤の中の整数。`text` は空でない。`readings`・`currents`・`potential`・`flow` は省略か `true`。`caption` は省略か空でない。
  - `levels`: `points` は 2〜5 個、`label` は空でない、`v` は 0 以上の有限の数、`hide` は省略か `true`。`steps` は省略か `points.length − 1` 個の文字列(`''` はよい)。
  - `illust`: `name` は `illustNames()` にあり、`alt` は空でない。
  - `choice` の選択肢の `figure` は、全部の選択肢にあるか、どれにもないか。
- データの置き換え: `src/learn/data/next/chapter1.json` を `src/learn/data/chapter1.json` に上書きで移し、`data/next/` を消す(`git mv -f`)。

### 書式の描き方(`src/ui/screens/learnText.ts`)
- `inline(text): Node[]`: `parseInline` の断片を、強調は `strong.learn-em`、ほかはテキストにする。
- `blockEl(block): HTMLElement`: 文字列は `p`、`formula` は `div.learn-formula`(上に `caption` を小さく、下に `text` を大きく)、`point` は `div.learn-point`(先頭に小さく「ポイント」)、`warn` は `div.learn-warn`(先頭に小さく「注意」)。中の文字は `inline` で描く。
- 強調を使える文字列は、すべて `inline` で描く(カードの `question`・`prompt`・選択肢の `why`・`hint`・`explain`、まとめの `summary`)。

### カードの描き方
- どのカードも、先頭に見出し `h2.learn-card-title`(`title`)。その下に図、その下に本文・問い。
- `figureEl(fig)`(`learnFigure.ts`)は `kind` で分ける。`circuit` は `figureBoard` の盤を今までどおり `staticBoardSvg` で描く。`levels`・`illust` はこのチケットでは `null`(T148)。選択肢の図はこのチケットでは描かない(T149。選択肢はラベルだけ)。
- `tweak`・`build` も見出しを出す(図と本文は今までどおり)。

### 文字の大きさと色(`learn.css`)
- 見出し `.learn-card-title`: 20 px・太字・`margin: 0 0 var(--space-3)`。
- 本文 `p`: 17 px・行の高さ 1.8。問い `.learn-question`: 18 px・太字。
- `.learn-em`: 太字・`color: var(--accent)`。
- `.learn-formula`: 中央寄せ、背景は `color-mix(in oklch, var(--accent) 10%, var(--surface))`、枠 1 px `var(--accent)`、角丸 `var(--radius)`、上下の余白 12 px。`text` は 24 px・太字・`font-variant-numeric: tabular-nums`、`caption` は 13 px・`var(--text-dim)`。
- `.learn-point`: 左に 4 px の線 `var(--warn)`、背景 `color-mix(in oklch, var(--warn) 12%, var(--surface))`、角丸は右側だけ、「ポイント」の札は 12 px・太字。
- `.learn-warn`: 同じ形で色は `var(--danger)`、札は「注意」。
- ブロックどうしの間は 12 px。ライトとダークの両方で読めること。

### 記録
- architecture.md の 8.15 に `inline`・`blockEl`・`figureBoard`・`illust.ts` とクラス名を書き足す。10「第 10 回」に「T146 実装済み」と書く。

## テスト
- `parseInline`(強調なし・1 つ・2 つ・先頭と末尾)、`hasPairedEmphasis`。
- `parseChapter` が拒否するもの: `title` がない、`**` が対でない、`levels` の `steps` の数が違う、ない挿し絵の名前、固定でない部品に `allowedValues` にない値を `set`、吹き出しに `part` と `marker` の両方、選択肢の一部だけに図。
- `figureBoard`: 1-3 の「電流を求める」の図の盤で `p1` が 3000、1-8 の「切れていると?」の図の盤に `p2` がない。
- データ: 第 1 章のすべての `text`・`choice`・`number` に図がある(カードの `figure` か、選択肢すべての `figure`)。すべてのカードに `title` がある。
- 今の `learn.test.ts` のうち、カードの位置(添字)に頼るものは新しい並びに合わせて直す。数値(「動かす」の読み値など)は変えない。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅、ライトとダーク)
- [ ] 1-3 の 1 枚目に見出し「抵抗は流れにくくする」、強調の「抵抗」「Ω(オーム)」が色付きの太字、式の箱「1 kΩ = 1000 Ω」と小さな「k(キロ)は 1000 倍」が出る
- [ ] 1-3 の「V・kΩ・mA の組」に式の箱とポイントの箱が出る。1-7 の「電力は熱になる」に注意の箱が出る
- [ ] 1-3 の「電流を求める」の図の抵抗が 3 kΩ、「抵抗を求める」の図に抵抗がない
- [ ] 選ぶ・数値のカードの理由・説明の強調が色付きで出る。まとめの強調も出る
- [ ] 8 単元すべてを最後まで進められる(高さの図・挿し絵・選択肢の図は、まだ出なくてよい)
- [ ] `npm run check` が成功する

## 対象外
- 高さの図・挿し絵(T148)、回路の図の数値・色・流れ・吹き出し・強調(T147)、選択肢の図(T149)
- 単元の面(`lesson801〜809.json`)と挿し絵の SVG の中身は変えない(誤りに見えたら止まって報告)

## 実装メモ

- 検証の道具(`fail`・`obj`・`rich` など)と文・図の検証は `src/learn/validate.ts` に切り出した(chapters.ts は単元・カードの組み立て)。`figure.ts` の `editParts(board, remove, set)` を `tweakBoard` と共有。
- `figureEl(fig)` は circuit だけ描く(`levels`・`illust` は null。T148)。選択肢の `figure` は検証だけで描かない(T149)。callout・highlight・readings などは検証だけ(T147)。
- 見出しは各カードの先頭 `h2.learn-card-title`。強調は `inline`(`ui/screens/learnText.ts`)で、tweak の `prompt`・build の `prompt` も通す。テストは `src/learn/format.test.ts`。
- 画面確認: 8 単元を最後(組むカードかまとめ)まで進め、1-3・1-7 の式・ポイント・注意の箱をスマホ幅/PC 幅、ライト/ダークで見た。

