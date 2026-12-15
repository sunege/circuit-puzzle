# T330: 応答の図(ステップ応答・インパルス応答)

## 目的
伝達関数 $H(s)$ にステップかインパルスを入れたときの出力を描く図 `ResponseFigure` を足す(型・検証・数値計算・描画)。

## 読むもの
- `docs/spec/3.68-learn-applied-3.md` の「3. 応答の図」と「計画で確かめたこと」の 2 つめの箇条だけ
- `src/learn/poles.ts`(T329。`polyRoots`)、`src/learn/bode.ts`(`coefValue`)、`src/learn/validateBode.ts`
- `src/learn/plot.ts`(`ticksBetween`・y の自動の範囲)、`src/ui/learnPlot.ts`(T322。枠・線・凡例・印の描き方をそろえる)
- `src/ui/learnWavePlace.ts` の `timeTicks`(時刻の札)
- `src/learn/types.ts`(`LessonFigure`)、`src/learn/validate.ts` の kind の分岐、`src/ui/screens/learnFigure.ts`

## 作るもの

### 型・検証
- 仕様 3 節の `ResponseFigure` を `types.ts` に足し、`LessonFigure` に入れる。
- 検証は新しい `src/learn/validateResponse.ts`:
  - `input` は `'step'` か `'impulse'`。`curves` 1〜3 個。`den` は 2〜5 個(先頭が 0 でない)。`num` の数は `den` 以下で、`impulse` は `den` より少ないこと(直達があるとインパルスが無限になる)。係数と `params` は bode と同じ決まり。
  - `tMax` は 0 より大きい有限の数。`marks` 0〜3 個(0 < t ≤ tMax、`text` 1〜16 文字)。`points` 0〜12 個(`curve` は曲線の番号、0 ≤ t ≤ tMax、y は有限、`text` 1〜16 文字)。

### 計算(新しい `src/learn/response.ts`。純粋)
- `responseSamples(num: number[], den: number[], input, tMax, n = 401): number[]` — 仕様 3 節のとおり、可制御標準形と 4 次のルンゲ・クッタ。刻みは min(1 / (50 × 極の大きさの最大), tMax / 4000)(`polyRoots`)。出力の時刻は 0〜tMax の等間隔 n 点(刻みは出力の時刻にちょうど止まるよう最後の一歩を縮める)。
- `responseData(fig): { ts; curves: number[][]; yRange; yTicks }` — y の範囲は関数のグラフと同じ決め方(0 を含め、5% の余白、目盛りの区切りに広げる)。
- `responseLabel(fig)`: 読み上げ(仕様 3 節)。

### 描画(新しい `src/ui/learnResponse.ts`)
- `responseFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-response` > `svg.response-svg` 320×192・凡例・`figcaption`)。`figureEl` に `case 'response'`。
- 横の札は `timeTicks(0, tMax, plot)`、縦の札は数(単位なし)、見出し「出力」「時刻」。`marks` は縦の破線と札、`points` は曲線の色の丸(半径 3.5)と札。ステップのときは y = 1 に薄い横の破線(入力の高さ)。
- 線の色・CSS の考え方は T322 にそろえる(`styles/learnResponse.css`)。

## テスト(数値は計画の実測。`toBeCloseTo` か相対誤差 1e-3)
- ローパス `num: [1], den: [1e-3, 1]`: ステップが t = 1 ms で 0.63212、2 ms で 0.86466。インパルスが t = 0 で 1000、1 ms で 367.88。
- ハイパス `num: [1e-3, 0], den: [1e-3, 1]` のステップが t = 0 で 1、1 ms で 0.36788。
- `num: [1], den: [1, 0.2, 1]`(ζ = 0.1)・`tMax: 10` のステップ: いちばん大きい点が t ≈ 3.157(±0.03)で 1.7292、t = 10 で 1.3369。
- ドラムのタンク `num: ['L/R', 0], den: ['L*C', 'L/R', 1]`、`params: { L: 0.47, C: 3.2e-6, R: 6800 }`・`tMax: 0.05` のインパルスが t = 10 ms で −11.669、50 ms で −14.548。
- `responseData` の y の範囲が 0 を含み、全部の値が範囲の中。
- 検証: `impulse` でハイパス(`num` と `den` が同じ数)、`num` が `den` より多い、`tMax` が 0、範囲の外の `marks`、`points` の `curve` が曲線の数以上で理由つきの不正。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、`figureEl` を import して次の 2 つを並べる: (1) `num: [1e6]`、`den: [1, 2000, 1e6]`・`[1, 500, 1e6]`・`[1, 100, 1e6]`(ω₀ = 1000、Q = 0.5・2・10 の 3 本)のステップ・`tMax: 0.03`。(2) 上のドラムのインパルス・`tMax: 0.05`・`marks: [{ t: 0.0077, text: '1 周期' }]`。線が枠に収まり、札が重ならない。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」に `response.ts`・`learnResponse.ts`・`validateResponse.ts` の 1〜2 行を足す

## 対象外
ステップ・インパルス以外の入力、逆変換の式を出すこと、スペクトルの図(T331)。

## 実装メモ

- `timeTicks` の札は秒の数だけなので、仕様の例に合わせて `responseTimeTicks`(`learnResponse.ts`)で µs・ms・s の単位を付けた。重なる札は `xTickLabels` で間引く。
- ステップの y = 1 の破線は、縦の範囲に 1 が入るときだけ描く(範囲は広げない)。読み上げは bode と同じく印と点の札を並べる。
- 縦の範囲は関数のグラフと同じ決め方(`autoRange`)なので、0 から上がるステップでも下に 1 区切りの余白が出る。
