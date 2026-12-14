# T315: 数式を MathML で描く

## 目的
T314 の式の木を MathML にして、本文の `$…$`・選択肢・式の箱(`tex`)に数式を出す。依存パッケージは足さない。

## 読むもの
- `docs/spec/3.66-learn-applied.md` の「1. 数式」の「描き方(MathML)」だけ
- `src/learn/math.ts`(T314 の `MathNode`・`parseMath`)、`src/learn/richText.ts`(`parseInline`)
- `src/ui/screens/learnText.ts`(`inline`・`blockEl`)、`src/ui/screens/learnCards.ts`(選択肢のボタン 70 行あたり)、`src/ui/dom.ts`(`h`)
- `src/ui/styles/learn.css` の `.learn-formula` まわり

## 作るもの

### MathML(新規 `src/ui/learnMath.ts`)
- `mathEl(tex: string, display: 'inline' | 'block'): MathMLElement` — `parseMath` の木を `document.createElementNS('http://www.w3.org/1998/Math/MathML', …)` で組む。`math.learn-math`、block は `display="block"`。
  - `mi`(upright は `mathvariant="normal"`。2 字以上の関数名はもともと立体なので付けなくてよい)・`mn`・`mo`(`stretchy` が false なら `stretchy="false"`)・`mtext`・`mspace width="…em"`・`mrow`・`mfrac`・`msqrt`・`mroot`・`msub`/`msup`/`msubsup`・`munder`/`mover`/`munderover`(`limits`。`movablelimits="true"` を `mo` に。本文の中では右下・右上に出る)・`mover accent="true"`(上の飾り)。
- 純粋に確かめたい部分(木 → タグ名と属性の並び)は、`learnMath.ts` の中で DOM を使わない関数に分けてテストしてよい(例: `mathSpec(node): { tag; attrs; children | text }`)。

### つなぐ
- `learnText.ts` の `inline(text)`: 式の断片は `mathEl(tex, 'inline')`。強調つきの式は `strong.learn-em` の中に入れる。
- `blockEl` の formula: `tex` があれば `.learn-formula-text` の中に `mathEl(tex, 'block')`。`text` はいまのまま。
- 選ぶの選択肢のボタンの `label`(図のある・ない両方)を `inline(label)` で出す。
- `parseMath` は検証を通ったデータにしか呼ばれないが、万一 `MathError` が出たら、その式を `code` の文字で出して落ちないようにする。

### CSS(`learn.css`。400 行に近ければ `learnMath.css` に分ける)
- `math.learn-math { font-family: "STIX Two Math", "Cambria Math", "Latin Modern Math", math; }`。本文の中の式は文字の高さに合う大きさ(`font-size: 1.05em` くらい)。色は `currentColor` を引き継ぐ。
- 式の箱の `math[display="block"]` は箱の中央、はみ出したら `.learn-formula-text` の中で横スクロール(`overflow-x: auto`)。

## テスト
- `learnMath.test.ts`(既存の UI のテストの書き方に合わせる。DOM が使えないなら純粋な `mathSpec` で): `i = C\frac{dv}{dt}` が `mi`・`mo`・`mi`・`mfrac`(分子 `mi d`・`mi v`)、`\Delta` が `mathvariant="normal"`、`v(t)` の `(` が `stretchy="false"`、`\left(` `\right)` は stretchy なし(既定で伸びる)、`\sum_{n=1}^{\infty}` が `munderover` で `mo` に `movablelimits`、`\int_0^T` が `msubsup`、`\dot{V}` が `mover accent="true"`、`\sqrt[3]{x}` が `mroot`(子は x・3 の順)。
- `learnText` の `inline` か `parseInline` で、`'**$i$ は**'` の式が強調の中に入る。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、学ぶの単元を開いた画面に `javascript_tool` で `await import('/src/ui/learnMath.ts')` と `/src/ui/screens/learnText.ts` を読み、本文(`inline`)と式の箱(`blockEl`)を `.learn-body` に足して見る。式の例は T314 のテストの「読める」の 11 個。分数・√・∫ の上下・Σ の上下・$\dot{Z}$・ℒ・`v(t)` のかっこ(大きくならない)・Δ(立体)を確かめる。ダークでも読める。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」に `learnMath.ts`(`mathEl`)と CSS の置き場所を書き足す

## 対象外
新しい命令、章・単元のデータ、図の caption・見出しの数式。

## 実装メモ
- `mathEl` の戻りは `MathMLElement | HTMLElement`(読めない式は `code`)。
- 関数名の後ろの U+2061 は、次がかっこでなければ `rspace="0.17em"`(無いと「sinωt」と詰まる)。
- 選択肢の中は `math-style: normal`(分数が小さすぎた)。式の箱は `overflow-y: hidden` と上下 6px の余白(縦のスクロールバーが出た)。
