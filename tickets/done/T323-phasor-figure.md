# T323: フェーザ図

## 目的
複素数・フェーザ・電圧の足し算を見せる、複素平面の矢印の図 `PhasorFigure` を足す(型・検証・配置・描画)。

## 読むもの
- `docs/spec/3.67-learn-applied-2.md` の「4. フェーザ図」だけ
- `src/learn/types.ts`(`LessonFigure`)、`src/learn/validate.ts` の `figure`(320 行あたり)
- `src/ui/learnWave.ts`(図の SVG の作り方・`s(...)` の小さな関数)、`src/ui/styles/learnWave.css`(線の色の変数 `--out`・`--out-2`…)
- `src/ui/screens/learnFigure.ts`(`figureEl` の振り分け)

## 作るもの

### 型・検証
- 仕様 4 節の `PhasorFigure`・`PhasorArrow` を `types.ts` に足し、`LessonFigure` に入れる。
- 検証は新しい `src/learn/validatePhasor.ts`(`validate.ts` の `figure` から呼ぶ。kind の一覧のメッセージに `phasor` を足す):
  - `arrows` 1〜4 個。`re`・`im` は有限の数で、長さが 0 でない。`from` は自分より前の番号。`label` は 1〜12 文字(`_` を除いて数える)。
  - `circle`・`ticks` は正の数。`ticks` は目盛りが半軸に 10 本以下になる値。
  - `arcs` は 0〜2 個。`from` は `'re'` か前後どちらでもよい矢印の番号、`to` は矢印の番号、`from` と `to` は違う。`text` は 1〜8 文字。
  - `axes.re`・`axes.im` は 1〜6 文字。

### 配置(新しい `src/learn/phasor.ts`。純粋)
- `phasorLayout(fig): PhasorLayout` — viewBox 280×280。縦横同じ縮尺で、原点・全部の矢印の始点と先・円(±circle)が、まわりに札の余白(28 px)を残して入る縮尺。原点は真ん中とは限らない(右と上へ伸びる矢印だけなら、原点は左下寄り。ただし原点から各軸の負の側に少なくとも 20 px)。
- 返すもの: `origin`(px)、`scale`(px / 1)、矢印ごとの `x0 y0 x1 y1`(px)・札の位置と `anchor`、円の半径(px)、目盛りの位置、弧の `path` の d と札の位置、軸の名前の位置。
- 札の位置: 始点が原点の矢印は、先から矢印の向きにさらに 10 px 先。`from` のある矢印は、矢印の真ん中から矢印の向きの左 90° へ 12 px。
- 弧: 仕様 4 節の決め方(角は −180°〜180°、正は反時計回り。SVG の y は下向きなので符号に注意)。
- `phasorLabel(fig): string`(読み上げ。「フェーザ図: V_R(大きさ 3、角 0°)、V_C(大きさ 4、角 −90°)」。大きさは 3 桁、角は整数の度)。

### 描画(新しい `src/ui/learnPhasor.ts`)
- `phasorFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-phasor` > `svg.phasor-svg`(`role="img"`・`aria-label`)と `figcaption`)。`figureEl` に `case 'phasor'`。
- 軸(実軸・虚軸)は細い線と端の小さな三角、名前は軸の正の端。目盛りは短い線。円は細い線。
- 矢印は太い線と先の三角(色は番号で `--out`・`--out-2`・`--out-3`・`--out-4`)。`dash` は破線、`proj` は先から両軸への細い破線。
- 名前は `text`。`_` のあとは `tspan`(小さく・下げる)。`dot` は最初の字の上に小さな点(`circle` か `tspan` の「˙」)。
- CSS は `styles/learnPhasor.css`(`styles/index.css` で読み込む)。最大の幅 320 px。

## テスト
- 配置: `arrows: [{ re: 3, im: 0, label: 'V_R' }, { re: 0, im: -4, from: 0, label: 'V_C' }, { re: 3, im: -4, label: 'V', dot: true }]` で、2 本目の始点の px が 1 本目の先の px と同じ、3 本目の先の px が 2 本目の先と同じ。縦横の縮尺が同じ(3 本目の px の長さ ÷ 5 = 1 本目 ÷ 3)。全部の端と札が 0〜280 の中。
- 円: `circle: 1` と `{ re: 0.7071, im: 0.7071, label: 'P', proj: true }` で、矢印の先の px が円の上(原点からの距離 = 円の半径の px)。
- 弧: `arcs: [{ from: 're', to: 0, text: 'θ' }]` (上の単位円の図。1 本目は 45°)で、弧は反時計回り(SVG の上へ)。`from: 0, to: 1` で 1 本目 0°・2 本目 −90° なら時計回り。
- 検証: 長さ 0・`from` が自分以降・`arcs` の `from` と `to` が同じ・矢印 5 本・`label` 13 文字が理由つきで不正。
- `phasorLabel` の文。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、`figureEl` を import して上の 2 つ(RC の足し算・単位円に `proj: true` と弧 θ)を並べる。矢印・名前・弧・軸の名前が重ならず読める。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」に `phasor.ts`・`learnPhasor.ts`・`validatePhasor.ts` の 1〜2 行を足す

## 対象外
回る動き、複素数の計算の札(大きさ・角は文で書く)。

## 実装メモ

- 軸の名前は 13 px(14 px だと単位円の右端が「実軸」にかかる)。軸の名前は、札や矢印に重なるとき反対側(実軸は下、虚軸は左)へ置く。
- 札は図の外へ出ないように内側へずらす。`dot` は `circle`。文字の幅は目安(全角 1、大文字 0.7、ほか 0.6 em)。
- 目盛りは座標の最大値まで、かつ図の中に入るものだけ(短い側は本数が少ない)。
