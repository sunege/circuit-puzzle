# T331: スペクトルの図(倍音の棒)

## 目的
単元の面を計算し、1 つの測定点の波を「基本の音の何倍か」ごとの振幅に分けて棒で描く図 `SpectrumFigure` を足す(型・検証・計算・描画)。

## 読むもの
- `docs/spec/3.68-learn-applied-3.md` の「4. スペクトルの図」と「計画で確かめたこと」の 3・4 つめの箇条だけ
- `src/learn/wave.ts`(`waveFigureData`・`lineOf`・`markerLine`。面の計算と測定点・印の読み方を使い回す)、`src/learn/figure.ts`(`figureBoard`)
- `src/learn/validate.ts` の波形の図の検証(`stage`・`show`・`set`・`remove`・`probes`・`fromS`)
- `src/ui/learnBode.ts`(T324。枠・目盛り・色の描き方をそろえる)、`src/ui/screens/learnFigure.ts`

## 作るもの

### 型・検証
- 仕様 4 節の `SpectrumFigure` を `types.ts` に足し、`LessonFigure` に入れる。`figureBoard` が受け取れるようにする(型を広げるだけ)。
- 検証(`validate.ts` の波形の図の検証を使い回す。長くなるなら新しい `validateSpectrum.ts`):
  - `stage`・`show`・`set`・`remove` は波形の図と同じ。`probe` は面の測定点か印の label。
  - `fundamental` は 0 より大きい有限の数。`harmonics` は 2〜16 の整数。`fromS` は 0 以上 durationS 未満で、(durationS − fromS) × fundamental が整数(差 1e-6 以下)。
  - `expect` は 1〜harmonics 個の 0 以上の有限の数。

### 計算(新しい `src/learn/spectrum.ts`。純粋)
- `harmonicAmps(times, values, fromS, toS, f0, n): number[]` — k = 1〜n の $\frac{2}{T}\left|\int_{fromS}^{toS} v\,e^{-j2\pi k f_0 t}dt\right|$。シミュレーションの点の台形則で、区間の端は隣の点から線形補間する(窓は掛けない)。
- `spectrumFigureData(stage, fig): { amps: number[]; yMax: number; yTicks }` — 面を `figureBoard` で計算し、測定点(か印)の値を間引かずに読む(`wave.ts` の読み方を、間引く前の値を返す小さな関数に分けて共有してよい)。図ごとにメモ化する。
- `spectrumLabel(fig, amps)`: 読み上げ(仕様 4 節。0.01 V 未満は省く)。
- `ui/spectrum.ts`(実験室のハン窓の FFT)は使わない・変えない(仕様「計画で確かめたこと」)。

### 描画(新しい `src/ui/learnSpectrum.ts`)
- `spectrumFigureEl(fig): HTMLElement`(`figure.learn-figure.learn-spectrum` > `svg.spectrum-svg` 320×192・`figcaption`)。`figureEl` に `case 'spectrum'`。
- 横は 1〜harmonics の札と見出し「何倍の音(1 = 250 Hz)」、縦は振幅 [V] の目盛り。測った値は塗った棒(`--out`)、`expect` は同じ位置に枠だけの棒(少し太い、`--out-2`)。凡例は `expect` があるときだけ「ゲームの計算」「理論」。
- CSS は `styles/learnSpectrum.css`。

## テスト(数値は計画の実測。相対誤差 1e-3、0 は 0.001 未満)
- `harmonicAmps` に振幅 2 の sin(3 × 100 Hz)と振幅 1 の cos(5 × 100 Hz)の和を 0〜0.02 s・1e-5 刻みで渡すと、1〜6 倍が 0・0・2・0・1・0。
- 面 id 95(ステージ 92)の想定解(`show: 'reference'`)の `OUT`、`fundamental: 250`、`harmonics: 9`、`fromS: 0.012` が 5.1026・0・0.8658・0・0.3298・0・0.1712・0・0.1044。
- 面 id 94(ステージ 91)の想定解の `OUT`・`harmonics: 8`・`fromS: 0.012` が 8.039・5.729・2.764・0.090・1.556・1.908・1.220・0.090(4 倍が 2 倍の 1/50 未満)。
- 検証: `fromS: 0.011`(区間 13 ms × 250 Hz = 3.25 周期)、`harmonics: 17`、面にない `probe`、`expect` が harmonics より多い・負で理由つきの不正。
- テストは単元の面でなく基本の面(`getStage`)で行ってよい(計算の関数は `StageDef` を受け取る)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、`figureEl` から面 id 95 の想定解の `OUT`(`harmonics: 9`)を、`expect: [5.121, 0, 0.873, 0, 0.333, 0, 0.173, 0, 0.106]` つきで描く。棒が枠に収まり、偶数倍の棒が見えない(0)。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」に `spectrum.ts`・`learnSpectrum.ts` の 1〜2 行を足す

## 対象外
実験室のスペクトル(ハン窓の FFT)を変えること、倍音でない周波数の成分(側波帯は表と関数のグラフで見せる)、第 16〜18 章の中身。

## 実装メモ
- 追加の決め: `probe` が電流の測定点なら不正(縦軸が [V] のため)。面の値は `wave.ts` の `figureSim`・`simSeries` で間引かずに読む。
- 縦軸の上端は極・零点の図と同じ「1・2・5 × 10ⁿ」への切り上げ(5.12 V → 10 V)。倍の数が 13 以上は横の札を 11 px にする。
- `learnSpectrum.ts` は単元の面でない id を `getStage` で読む(プレビューで id 95 を `figureEl` に渡すため。検証は単元の面だけ通す)。
