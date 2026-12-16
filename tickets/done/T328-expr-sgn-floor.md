# T328: 式の関数 sgn・floor を足す

## 目的
関数のグラフで方形波・のこぎり波を描けるよう、図の式(`src/learn/expr.ts`)に `sgn` と `floor` を足す。

## 読むもの
- `docs/spec/3.68-learn-applied-3.md` の「1. 式の関数を足す」だけ
- `src/learn/expr.ts`(`FUNCS`)、`src/learn/expr.test.ts`(書き方)

## 作るもの
- `FUNCS` に `sgn: Math.sign`・`floor: Math.floor` を足す。`RESERVED_NAMES` は `FUNCS` から作るので自動で入る。
- 3.67 の仕様の「2. 式の計算」に関数の一覧があれば 1 行書き足す(`docs/spec/3.67-learn-applied-2.md`。なければ足さない)。

## テスト
- `evalExpr(parseExpr('sgn(x)'), { x: -2 })` が −1、x = 0 で 0、x = 3 で 1。
- `floor(2.7)` が 2、`floor(-0.5)` が −1。
- のこぎり波 `x/pi - 2*floor((x+pi)/(2*pi))` が x = π/2 で 0.5、x = 3π/2 で −0.5。
- `params` に `sgn` か `floor` の名前を使うと検証で不正(`RESERVED_NAMES`)。
- 既存の章の JSON がすべて検証を通る(今のテストのまま)。

## 受け入れ基準
- `npm run check` が通る
- プレビューの確認は要らない

## 対象外
ほかの関数(`mod`・和の記号など)、図の種類(T329〜T331)。

## 実装メモ
- `FUNCS` に `sgn: Math.sign`・`floor: Math.floor` を足しただけ。`RESERVED_NAMES` には自動で入る。
- 3.67 の 2 節の関数一覧に 1 行書き足した。
- params に `sgn`・`floor` を使うと不正になるテストは `plot.test.ts` の不正の表に足した(式の計算のテストは `expr.test.ts`)。
