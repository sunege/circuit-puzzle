# T314: 数式の記法を読む(TeX の一部 → 式の木)

## 目的
「学ぶ」の応用編で数式を書けるように、TeX の一部を読んで式の木にする純粋な関数と、章の JSON の検証を作る。描く(MathML)のは T315。

## 読むもの
- `docs/spec/3.66-learn-applied.md` の「1. 数式」の「書き方」「使える記法」だけ
- `src/learn/richText.ts`(`parseInline`・`hasPairedEmphasis`)、`src/learn/validate.ts`(`rich`・`block` の `formula`)、`src/learn/types.ts`(`LessonBlock`)
- `src/learn/chapters.ts` の choice の選択肢の `label`(76 行あたり)
- `docs/arch/ui-learn.md` の「書式・図」の最初の段落

## 作るもの

### 式の木(新規 `src/learn/math.ts`。DOM に触れない)
- 型 `MathNode`(名前は自由。T315 が MathML に写せること):
  - `{ t: 'mi'; v: string; upright?: true }`(変数・関数名。大文字のギリシャ文字・`\mathrm` の 1 字・関数名は upright)
  - `{ t: 'mn'; v: string }`、`{ t: 'mo'; v: string; stretchy?: boolean }`(`( ) [ ] |` は `stretchy: false`、`\left` `\right` のものは true)、`{ t: 'mtext'; v: string }`、`{ t: 'space'; em: number }`
  - `{ t: 'row'; c: MathNode[] }`、`{ t: 'frac'; num; den }`、`{ t: 'sqrt'; c; index? }`
  - `{ t: 'script'; base; sub?; sup? }`(`^` `_`。`'` は `sup` に ′)、`{ t: 'limits'; base; under?; over? }`(`\sum \prod \lim` の添え字。式の箱では下と上、本文では右下・右上に出す印として T315 が `movablelimits` を使う)
  - `{ t: 'accent'; base; mark: '˙' | '¨' | '¯' | '^' | '→' }`
- `parseMath(src: string): MathNode` — spec の「使える記法」をすべて読む。読めなければ `MathError`(`message` は日本語で理由と位置。例: 「使えない命令 \\foo(5 文字目)」「{ が閉じていません」「^ が 2 回あります」「日本語は \\text{…} の中に書きます」「空の式です」)。
  - `-` は `mo` の `−`(U+2212)。`\le`/`\leq` などの別名は同じ記号。`\mathcal` は `L`・`F` だけ(ℒ・ℱ)。`\text{…}` の中は文字そのまま(`{` `}` の入れ子は不可でよい)。
  - `\int` は `script`(右下・右上)、`\sum \prod \lim` は `limits`。関数名(`\sin` など)のあとに見えない関数適用の `mo`(U+2061)を入れる。
- `splitMath(text: string): ({ math: false; text: string } | { math: true; tex: string })[]` — 本文を `$` で分ける。`\$` は文字の `$`(分けたあとの文字では `$` に戻す)。`$` が対にならなければ `MathError`。
- `mathError(text: string): string | null` — 本文の `$…$` をすべて `parseMath` に通し、最初の理由を返す(なければ null)。

### 強調と組み合わせる(`richText.ts`)
- `parseInline` は、まず `splitMath` で分け、文字の部分だけ `**` で強調を切る(強調の状態は式をはさんでも続く: `**電流 $i$ は**` は「電流 」「$i$」「 は」がどれも強調)。戻り値に式の断片 `{ tex: string; em: boolean }` を足す(形は自由。`learnText.ts` の `inline` は T315 で直すので、この時点では式の断片を `$…$` のまま文字で出してよい)。
- `hasPairedEmphasis` は式の外の `**` だけを数える。

### 検証(`validate.ts`・`chapters.ts`)
- `rich` で、`hasPairedEmphasis` に加えて `mathError` を見る。理由つきの不正(例: `cards[2].body[0] の式: 使えない命令 \foo(5 文字目)`)。
- 選ぶの選択肢の `label` も `rich` と同じ検証(`$` を使える)にする。
- 式の箱: `{ kind: 'formula', text?, tex?, caption? }`。`text` と `tex` はちょうど一方(両方・どちらもなしは不正)。`tex` は `parseMath` に通る式(`$` で囲まない)。型 `LessonBlock` の formula を `{ kind: 'formula'; text: string; caption? } | { kind: 'formula'; tex: string; caption? }` にする(描画は T315。この時点では `tex` を文字のまま出してよい)。
- 第 1〜10 章のデータは今のまま通る(`$` を使っていない)。

## テスト(新規 `src/learn/math.test.ts`。ほかは既存のテストの隣)
- 読める: `i = C\frac{dv}{dt}`、`v(t) = V\left(1 - e^{-t/RC}\right)`、`V_\mathrm{rms} = \sqrt{\frac{1}{T}\int_0^T v^2\,dt}`、`\dot{Z}_C = \frac{1}{j\omega C}`、`\mathcal{L}[e^{-at}] = \frac{1}{s+a}`、`\Delta V \approx \frac{I}{2fC}`、`\sum_{n=1}^{\infty} \frac{1}{n^2}`、`\sqrt[3]{x}`、`f'(t)`、`\text{電圧} = 12.5\,\mathrm{V}`、`\sin\omega t`。
- 木の形(代表だけ): `RC` は `mi` R と `mi` C の 2 つ。`12.5` は `mn` 1 つ。`-` は `mo` の `−`。`v(t)` の `(` は `stretchy: false`、`\left(` は true。`\Delta` は upright の `mi`、`\delta` は upright なし。`x^2_1` と `x_1^2` は同じ木。`x^12` の上付きは 1 だけ(2 は後ろの `mn`)。`\sin` のあとに U+2061。`\sum_{n=1}^{\infty}` は `limits`、`\int_0^T` は `script`。
- 読めない(どれも `MathError` で、理由に命令名か位置を含む): `\foo`、`\frac{1}`、`{a`、`a}`、`x^2^3`、`x_1_2`、`電圧 = 1`、空文字・空白だけ、`\mathcal{A}`、`\left( x`(`\right` がない)。
- `splitMath`: `'a $x$ b'` → 3 つ。`'5 \$ です'` → 文字 1 つで `'5 $ です'`。`'$x'` は不正。
- `parseInline`: `'**電流 $i$ は**大事'` で式の断片が強調つき、`'$a**b$'` は強調なし(式の中の `**`)。`hasPairedEmphasis('$**$ **x**')` は true。
- 検証: 本文 `'$\\foo$'`・選択肢の label `'$x$$'`・formula の `text` と `tex` の両方・どちらもなし、が理由つきで不正。formula `tex: 'v = RI'` は通る。`allChapters()` が今までどおり通る。

## 受け入れ基準
- `npm run check` が通る
- `docs/arch/ui-learn.md` の「書式・図」に `math.ts`(`parseMath`・`splitMath`・`mathError`・`MathNode`)と formula の `tex` を書き足す

## 対象外
MathML の描画・CSS(T315)。新しい章・単元の面。spec にない命令。

## 実装メモ
- 木の型は `learn/math.ts` の `MathNode`。`\mathrm{rms}` は upright の `mi` 1 つ('rms')にまとめる。`\infty`・`\partial` は `mo` でなく `mi`(演算子の間隔を付けない)。
- `'` と後ろの `^` は 1 つの `sup`(row)。`\{ \}` も `\left` なしでは `stretchy: false`。`\frac`・`\sqrt`・飾りの引数は `{…}` なしの 1 字も可。
- T315 へ: `learnText.ts` の `inline` は式を `$…$` のまま、式の箱の `tex` も文字のまま出している。選択肢の label は検証だけ `rich` にしたので、描く側も `inline` を通す必要がある。
