# T321: 式の計算と関数のグラフの型・検証

## 目的
図の曲線・係数を文字の式で書けるように、小さな式の計算(`learn/expr.ts`)を作る。あわせて関数のグラフの図 `PlotFigure` の型・検証と、描く前の純粋な計算(点・範囲・目盛り)を作る。描画は T322。

## 読むもの
- `docs/spec/3.67-learn-applied-2.md` の「2. 式の計算」「3. 関数のグラフ」だけ
- `src/learn/types.ts`(`LessonFigure`・`WaveMark`)、`src/learn/validate.ts` の `figure`(320 行あたり。`wave`・`waveMark` の書き方)
- `src/ui/graphAxis.ts` の `niceTicks`、`src/ui/graphGrid.ts` の `fmtTick`(目盛りに使う)

## 作るもの

### 式(`src/learn/expr.ts`。純粋)
- `parseExpr(src: string): Expr`。読めなければ `ExprError`(`message` に理由と位置。例「3 文字目: 掛け算は * で書きます」)。文法は仕様 2 節(優先順位: `+ -` < `* /` < 単項の `-` < `^`(右結合)。`-x^2` = −(x²))。
- `evalExpr(e: Expr, env: Record<string, number>): number`(`x` と `t` は env の `x`。`pi`・`e` は定数。関数は `Math` の同名、`ln` = `Math.log`、`log10` = `Math.log10`)。
- `exprNames(e: Expr): string[]`(式が使う変数・params の名前。定数・関数名は含めない)。
- `RESERVED_NAMES`(`x t pi e` と関数名)。

### 型(`types.ts`)
- 仕様 3 節の `PlotFigure`(`PlotAxis`・`PlotCurve`・`PlotMark` を名前つきの型にしてよい)を `LessonFigure` に足す。

### 検証(新しい `src/learn/validatePlot.ts`。`validate.ts` の `figure` から呼ぶ。validate.ts は 350 行あるので新しいファイルに)
- `x.from < x.to`、`step` は正、`y` があれば `y.from < y.to`。
- `curves` は 1〜4 個。`y` が `parseExpr` で読め、使う名前は `x`・`t` と `params` の名前だけ(ほかは「知らない名前 R」)。401 点のうち有限の点が 2 つ以上。`label` は 1〜12 文字。
- `params` の名前は英字で始まる英数字と `_`、`RESERVED_NAMES` と重ならない、値は有限の数。
- `marks` は 0〜4 個、`x`・`y` の少なくとも一方、`x` は x の範囲、`y` は(`y` があれば)その範囲の中、`text` は 1〜16 文字。
- どれも `validate.ts` と同じ形の理由つきの不正。`figure` の kind の一覧のメッセージに `plot` を足す。

### 計算(新しい `src/learn/plot.ts`。純粋)
- `plotData(fig: PlotFigure): { xs: number[]; curves: (number | null)[][]; yRange: [number, number]; xTicks: Tick[]; yTicks: Tick[] }`(`null` は線を切る点。範囲・目盛りの決め方は仕様 3 節)。`Tick` は `{ value; label }`(`learnWavePlace.ts` の `Tick` と同じ形。ui から型を import しないなら learn 側に定義する)。
- π の目盛りの札: `piLabel(k)`(k は π/2 の何倍か。0 →「0」、1 →「π/2」、2 →「π」、3 →「3π/2」、−1 →「−π/2」、−2 →「−π」)。

## テスト(`expr.test.ts`・`plot.test.ts`・検証は既存の学ぶのテストの書き方)
- 式: `2*sin(pi/6)` = 1、x = 3 で `-x^2` = −9、`2^3^2` = 512、`(1+2)*3` = 9、`exp(-t/(R*C))` が env `{ x: 1, R: 1000, C: 0.001 }` で e⁻¹、`1.5e3/3` = 500、`log10(1000)` = 3、x = 0 で `1/x` が Infinity、`sqrt(-1)` が NaN。`exprNames('A*sin(w*x+phi)')` が `['A','w','phi']`(順は問わない)。
- 式の不正: `2x`・`sin x`・`foo(1)`・`(1+2`・`1+`・`3 $ 4`・空の文字列が `ExprError`。
- 検証: 正しい図(`{ kind: 'plot', x: { from: 0, to: 6.2832, pi: true }, curves: [{ y: 'sin(x)', label: 'sin' }, { y: 'cos(x)', dash: true }] }`)が通る。知らない名前・`params` の名前が `pi`・`x.from >= x.to`・曲線 5 個・`text` 17 文字・`label` 13 文字・範囲の外の印が理由つきで不正。
- 計算: 上の図の `xs.length` は 401、`yRange` が 0 を含み −1〜1 を含む、x の目盛りの札が「0」「π/2」「π」「3π/2」「2π」。`1/x`(x = −1〜1)で x = 0 の点が `null`。`y: { from: -2, to: 2 }` を書けば `yRange` は [−2, 2]。

## 受け入れ基準
- `npm run check` が通る
- `docs/arch/ui-learn.md` の「書式・図」に `expr.ts`(`parseExpr`・`evalExpr`・`exprNames`)と `PlotFigure`・`validatePlot.ts`・`plot.ts` の 1〜2 行を足す

## 対象外
描画(T322)。複素数の計算(T324 が係数だけに使う)。

## 実装メモ

- `exprNames` は変数 x(t も x)も返す。テスト例 `['A','w','phi']` は本文と食い違うので、本文どおり `['A','w','phi','x']` にした(ユーザー確認 2026-12-14)。
- 検証の「描ける点が 2 つ以上」は、線を切る条件(有限で絶対値 1e6 以下)で数える。指数は `2^-x` も書ける。
- `x.pi` は `step` より優先。端を丸めて書いた範囲(6.283 など)でも端の π の目盛りを出し、value は範囲に収める。
- `ui/screens/learnFigure.ts` の `plot` は `null` を返すだけ(T322 で描画に置き換える)。
- `Tick` は `learn/plot.ts` に定義(ui から import しない)。
