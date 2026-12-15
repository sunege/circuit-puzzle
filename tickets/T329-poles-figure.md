# T329: 極・零点の図

## 目的
伝達関数 $H(s)$ の極(×)と零点(○)を $s$ 平面に描く図 `PolesFigure` を足す(型・検証・根の計算・配置・描画)。根を求める `polyRoots` は T330 も使う。

## 読むもの
- `docs/spec/3.68-learn-applied-3.md` の「2. 極・零点の図」と「計画で確かめたこと」の 1 つめの箇条だけ
- `src/learn/bode.ts`(`coefValue`・複素数の小さな計算)、`src/learn/validateBode.ts`(係数と `params` の検証を使い回す)
- `src/learn/phasor.ts`・`src/ui/learnPhasor.ts`(T323。縦横同じ縮尺の枠・札の置き方・色をそろえる)
- `src/learn/types.ts`(`LessonFigure`)、`src/learn/validate.ts` の kind の分岐、`src/ui/screens/learnFigure.ts`

## 作るもの

### 型・検証
- 仕様 2 節の `PolesFigure` を `types.ts` に足し、`LessonFigure` に入れる。
- 検証は新しい `src/learn/validatePoles.ts`(`validate.ts` の kind の分岐から呼ぶ):
  - `systems` 1〜3 個。`den` は 2〜5 個の係数で先頭が 0 でない。`num` は 1〜5 個で全部 0 は不正。係数と `params` は bode と同じ決まり(関数を共有してよい)。`label` は 1〜12 文字。
  - `re`・`im` は `min < max` の有限の数。`circle.r` は数か式で、値が 0 より大きい。`circle.label` は 1〜8 文字。

### 計算(新しい `src/learn/poles.ts`。純粋)
- `polyRoots(coefs: number[]): { re: number; im: number }[]` — 降べきの係数(先頭の 0 は落とす)。1・2 次は公式、3・4 次はデュラン・ケルナー法(収束するまで。上限 500 回)。虚部が大きさの 1e-9 倍未満なら 0 にし、共役の組の値をそろえる。実部の小さい順、同じなら虚部の大きい順に並べる。
- `rootMarks(roots)`: 差が大きさの 1e-6 倍未満の根をまとめ、重なりの数(`count`)を持たせる。
- `polesLayout(fig): PolesLayout` — viewBox(280×280 が基本。縦横の縮尺が違うときも同じ大きさ)、範囲(仕様 2 節の自動の決め方)、目盛り、極・零点の印の位置と `count`、範囲の外の印(枠の端の三角)、`values` の札の文字と位置、`circle` の半径。
- `rootText(r)`: 「−1」「−0.5 ± j0.866」「j1000」の形(有効数字 3 けた、1000 以上は「1k」。共役の組は上の 1 つだけに札)。
- `polesLabel(fig)`: 読み上げ(仕様 2 節)。

### 描画(新しい `src/ui/learnPoles.ts`)
- `polesFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-poles` > `svg.poles-svg`・凡例・`figcaption`)。`figureEl` に `case 'poles'`。
- 左半分の薄い色と「安定」、軸(jω 軸は太め)・目盛り・軸の見出し「σ(実部)」「jω(虚部)」、×(極)・○(零点。中は白)、重なりの「2」、`circle` の破線と札。系の色は bode の曲線と同じ並び。
- CSS は `styles/learnPoles.css`(`index.css` の @import の順は学ぶの図の並びの最後に足す)。

## テスト(数値は計画の実測。`toBeCloseTo`)
- `polyRoots([1e-3, 1])` が −1000。`[1, 3, 2]` が −2・−1。`[1, 2, 2, 1]` が −1・−0.5 ± j0.86603(共役の虚部がちょうど符号違い)。`[1, 0, 0, 0, 1]` が ±0.70711 ± j0.70711。`[0, 1, 2]`(先頭の 0)が −2。
- 重なり: `[1, 2, 1]` の `rootMarks` が −1 の 1 つで `count` 2。
- ドラムのタンク `den: ['L*C', 'L/R', 1]`、`params: { L: 0.47, C: 3.2e-6, R: 6800 }` の極が −22.978 ± j815.09。ハイパス `num: ['R*C', 0]` の零点が 0。
- 配置: `re`・`im` を省いた `[1, 2, 2, 1]` で範囲が縦横同じで 0 を含み、全部の根が枠の中。`re: { min: -100, max: 20 }` を書いたドラムで、横の範囲が −100〜20、縦は自動。範囲の外の根が三角の印になる。
- `rootText` が「−0.5 ± j0.866」「−1k」の形。
- 検証: `den` が 1 個、`den` の先頭が 0、`num` が全部 0、`systems` が 4 個、`re.min ≥ re.max`、`circle.r` が 0 で理由つきの不正。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、`figureEl` を import して次の 2 つを並べる: (1) `[1, 2, 2, 1]`・`values: true`。(2) Q 違いの 3 系 `den: [1, 2000, 1e6]`・`[1, 500, 1e6]`・`[1, 100, 1e6]`(ω₀ = 1000、Q = 0.5・2・10。Q = 0.5 は −1000 の重なり)、`num: [1e6]`と `circle: { r: 1000, label: 'ω₀' }`。印が枠に収まり、札が重ならない。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」に `poles.ts`・`learnPoles.ts`・`validatePoles.ts` の 1〜2 行を足す

## 対象外
極が動くアニメーション、応答の図(T330)、伝達関数を回路から自動で出すこと。

## 実装メモ

- `polyRoots`・`rootMarks` は `src/learn/roots.ts`(400 行の決まりで分けた。`poles.ts` からも出す)。複素数の計算は `bode.ts` のものを export して使う。
- 3・4 重根はデュラン・ケルナー法だけだと 1e-5 ほどずれて重なりにまとまらないので、近い根の固まりは導関数のニュートン法で詰め直す。
- `rootText` の純虚数は「±j1k」(仕様の例「j1000」は、1000 以上は k の決まりに合わせた)。定数項が 0 の根は先に分けて原点にする。
- 枠は常に 222×222 の正方形。札は他の札・印・軸・円の線を避ける候補を選ぶ(軸は避けきれないとき重なる)。
