# T324: 周波数特性の図(ボード線図)

## 目的
伝達関数 $H(s)$ の大きさ(と位相)を、周波数の対数の目盛りで描く図 `BodeFigure` を足す(型・検証・計算・描画)。

## 読むもの
- `docs/spec/3.67-learn-applied-2.md` の「5. 周波数特性の図」と「計画で確かめたこと」の 2 つめの箇条だけ
- `src/learn/expr.ts`(T321。係数の式)、`src/learn/validatePlot.ts`(T321。`params` の検証を使い回す)
- `src/ui/learnPlot.ts`(T322。軸・目盛り・線・凡例・印の描き方をそろえる)
- `src/learn/types.ts`(`LessonFigure`)、`src/ui/screens/learnFigure.ts`

## 作るもの

### 型・検証
- 仕様 5 節の `BodeFigure` を `types.ts` に足し、`LessonFigure` に入れる。
- 検証は新しい `src/learn/validateBode.ts`(`figure` から呼ぶ。kind の一覧に `bode`):
  - `curves` 1〜3 個。`num`・`den` は 1〜6 個の係数で、`den` の先頭は 0 でない。係数は有限の数か、`parseExpr` で読めて `params`・定数だけを使う式(`x`・`t` は不正)で、値が有限。`label` は 1〜12 文字。
  - `fMin > 0`、`fMax / fMin` が 2 以上 1e6 以下。`gain` は `'db'` か `'ratio'`。
  - `marks` 0〜3 個(`f` は範囲の中、`text` 1〜16 文字)。`points` 0〜12 個(`curve` は曲線の番号、`f` は範囲の中、`gain` は有限、`text` は 1〜16 文字)。

### 計算(新しい `src/learn/bode.ts`。純粋)
- 複素数の小さな計算(足し算・掛け算・割り算・大きさ・偏角)。依存は足さない。
- `bodeResponse(num: number[], den: number[], f: number): { ratio: number; db: number; phaseDeg: number }`(係数は降べき、$s = j2\pi f$。位相は atan2 のまま −180〜180)。
- `bodeData(fig): { fs: number[]; curves: { gain: number[]; phase: number[] }[]; gainRange; phaseRange; fTicks; gainTicks; phaseTicks }` — 241 点(対数で等間隔、両端を含む)。`gain` は `fig.gain` の単位。`phase` は仕様 5 節のとおりつなぐ。範囲・目盛りの決め方も仕様 5 節(横の札は「10」「100」「1k」「10k」「100k」「1M」、細い線は 2〜9 倍)。

### 描画(新しい `src/ui/learnBode.ts`)
- `bodeFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-bode` > `svg.bode-svg`・凡例・`figcaption`)。`figureEl` に `case 'bode'`。
- 大きさのグラフ(320×192)。`phase` があればその下に同じ幅の位相のグラフ(高さ 140 くらい。横の札は下のグラフにだけ)を同じ `svg` に。縦の札は「0 dB」「−20 dB」か「0.5」、位相は「−45°」。
- `marks` は両方のグラフを通る縦の破線と、上のグラフの札。`points` は曲線の色の丸(半径 3.5)と札。範囲の外は枠で切る。
- 線の色・凡例・CSS の考え方は T322 にそろえる(`styles/learnBode.css`)。
- 読み上げ: 「周波数特性: <label>」と印の文。

## テスト(数値は計画で計算した理論値。`toBeCloseTo`)
- ローパス `num: [1], den: ['R*C', 1]`、`params: { R: 1000, C: 1e-7 }` で、`bodeResponse` の f = 1591.55 Hz が −3.010 dB・−45.0°、15915.5 Hz が −20.04 dB・−84.29°。
- ハイパス `num: ['R*C', 0], den: ['R*C', 1]` の f = 1591.55 Hz が −3.010 dB・+45.0°。
- 並列 LC `num: ['L/R', 0], den: ['L*C', 'L/R', 1]`、`params: { L: 88e-6, C: 4.7e-7, R: 1000 }` の f = 24747.4 Hz が倍 1.000、25000 Hz が倍 0.5587・−56.03°、20000 Hz が倍 0.03186。
- 位相をつなぐ: 3 次 `num: [1], den: ['1/w^3', '2/w^2', '2/w', 1]`、`params: { w: 6283.185 }`、`fMin: 100, fMax: 100000` の `bodeData` で、f = 1 kHz にいちばん近い点の位相が −135 付近、最後の点(100 kHz)の位相が −268.85(atan2 のままだと +91.15)。位相の隣の点との差がどこも 180° 未満。
- 範囲・目盛り: 上のローパスの `fMin: 10, fMax: 100000` で横の札が「10」「100」「1k」「10k」「100k」、dB の範囲の上が 0、下が −80 より下にならない。`gain: 'ratio'` で範囲の下が 0。
- 検証: `fMax / fMin` が 1.5、`den` の先頭が 0、係数の式に `x`、知らない名前、`points` の `curve` が 3(曲線 1 本)、範囲の外の `marks` が理由つきで不正。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、`figureEl` を import して次の 2 つを並べる: (1) 上のローパス・`fMin: 10, fMax: 100000`・`phase: true`・`marks: [{ f: 1591.55, text: 'fc' }]`。(2) 上の並列 LC・`gain: 'ratio'`・`fMin: 15000, fMax: 40000`・`points: [{ f: 20000, gain: 0.032 }, { f: 24500, gain: 0.280, text: 'ゲームの計算' }, { f: 25000, gain: 0.277 }, { f: 30000, gain: 0.035 }]`。線が枠に収まり、山の上の点が線より下に見え、札が重ならない。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」に `bode.ts`・`learnBode.ts`・`validateBode.ts` の 1〜2 行を足す

## 対象外
回路から特性を自動で測ること、極・零点の図、ステップ応答の図。

## 実装メモ

- `fMax / fMin` の下限は 10 → 2(受け入れ基準の 15k〜40k が不正になるため。2026-12-14 ユーザー確認)。テストの「5 は不正」は 1.5 に。
- 10 のべきの札が 2 本に満たない範囲は 2〜9 倍にも札を書く(重なる札は描く側の `bodeFreqLabels` が省く)。
- y の範囲は曲線だけから決める(`points` は広げない。外の点は切り、札も出さない)。dB の −∞(大きさ 0)は枠の下へ出す。
- 軸の見出し「大きさ」「大きさ(倍)」「位相」「周波数 [Hz]」を足した(仕様にない)。
