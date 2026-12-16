# T320: 数式の命令を足す(\arctan・\parallel・\overline など)

## 目的
第 13〜15 章で使う数式の命令を、`$…$`・式の箱で書けるようにする。

## 読むもの
- `docs/spec/3.67-learn-applied-2.md` の「1. 数式の命令を足す」だけ
- `src/learn/math.ts`(`FUNCTIONS`・`ACCENTS`・記号の表・`\mathcal` の分岐)、`src/learn/math.test.ts`(書き方)
- `src/ui/learnMath.ts`(`mathSpec` の `accent`)

## 作るもの
- 関数名(立体)に `arcsin`・`arccos`・`arctan` を足す(`\sin` と同じ扱い。`\arctan\omega RC` も `\arctan(x)` も読める)。
- 記号に `\equiv`(≡)・`\sim`(∼)・`\parallel`(∥)を足す(`mo`)。
- `\overline{…}`: まとまり(か 1 字)を取り、上に中身の幅いっぱいの線を引く。木は新しい種類か、`accent` に「伸びる」印を足す(どちらでもよい)。MathML は `<mover accent="true">` に `<mo stretchy="true">‾</mo>`(U+203E)か `¯`(U+00AF)。`\bar` は今のまま(1 字用・伸ばさない)。
- 3.66 の命令の一覧(`docs/spec/3.66-learn-applied.md` の「使える記法」)に、足した命令を書き足す(1 行ずつ)。

## テスト
- `parseMath('\\phi = -\\arctan\\omega RC')` が読め、`arctan` が立体の関数名になる。`\\arcsin(x)`・`\\arccos x` も読める。
- `R_1 \\parallel R_2`・`a \\equiv b`・`x \\sim y` が読める(記号がそれぞれ ∥・≡・∼)。
- `\\overline{z}`・`\\overline{V_1 + V_2}`・`\\overline z` が読める。`\\overline{` (閉じない)は理由つきの `MathError`。
- `mathSpec` の `\\overline{ab}` が `mover`(accent)で、印の `mo` が伸びる指定を持つ。

## 受け入れ基準
- `npm run check` が通る
- プレビューの確認は要らない(既存の描画の経路をそのまま使う)

## 対象外
ほかの命令(`\underbrace`・`\begin{cases}` など)、計算用の式(T321)。

## 実装メモ
- `\overline{…}` は木の `accent` に `stretchy?: true` を足して表した(`mark` は `'‾'`(U+203E)。`AccentMark` に追加)。MathML は `<mo stretchy="true">‾</mo>`。`\bar` は従来どおり `¯`・伸ばさない。
- `arcsin`・`arccos`・`arctan` は `FUNCTIONS` に足しただけ(`\sin` と同じ扱い)。`\equiv`・`\sim`・`\parallel` は `SYMBOLS` に足した(`mo`)。
- 3.66 の「使える記法」(`docs/spec/3.66-learn-applied.md`)に、足した命令を書き足した。
- 仕様からの逸脱なし。プレビューの確認は省略(ticket 指定どおり、既存の描画の経路)。
