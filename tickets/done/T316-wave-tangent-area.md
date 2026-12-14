# T316: 波形の図の接線と面積

## 目的
微分 = 接線の傾き、積分 = 面積を、単元の波形の図の上で見せる。`WaveFigure` に接線(`tangents`)と塗り(`areas`)を足し、傾きと面積を計算する純粋な関数を作る。

## 読むもの
- `docs/spec/3.66-learn-applied.md` の「2. 波形の図の接線と面積」だけ
- `src/learn/types.ts`(`WaveFigure`・`WaveMark`)、`src/learn/validate.ts`(`wave`・`waveMark`。176〜225 行あたり)
- `src/learn/wave.ts`(`WaveData`・`waveFigureData`・`waveYRange`)、`src/learn/wave.test.ts`(書き方)
- `src/ui/learnWave.ts`(`waveSvg`・`waveFigureEl`)、`src/ui/learnWavePlace.ts`(`placeMarkTexts`)
- 色・線のクラスは `src/ui/styles/` の `wv-` で始まるもの(`grep -rn "wv-" src/ui/styles`)

## 作るもの

### 型と検証
- `WaveTangent { probe: string; t: number; text?: string }`、`WaveArea { probe: string; from: number; to: number; text?: string }`。`WaveFigure.tangents?: WaveTangent[]`(1〜3 個)・`areas?: WaveArea[]`(1〜2 個)。
- 検証(`validate.ts` の `wave`): `probe` は図が描く線の名前(`probes` があればその中、なければ面の測定点の `label`)。`t`・`from`・`to` は `fromS ?? 0` 以上 `durationS` 以下、`from < to`。`text` は 1〜16 文字。空の配列・個数の超過は不正。どれも理由つき。

### 計算(`wave.ts`。純粋)
- `waveSlope(data: WaveData, label: string, t: number): number` — 線 `label` の、`t` にいちばん近い点 i での中心差分 `(v[i+1] − v[i−1]) / (times[i+1] − times[i−1])`。端は片側差分。線がなければ Error。
- `waveArea(data: WaveData, label: string, from: number, to: number): number` — `from`〜`to` の台形の和。両端は線形補間した値で切る。

### 描画(`learnWave.ts`)
- `WaveSvgInput` に `tangents?: { line: number; t: number; v: number; slope: number; text?: string }[]`・`areas?: { line: number; from: number; to: number; text?: string }[]`(`waveFigureEl` が `WaveData` と `waveSlope` から作る。`v` は時刻 t の値で、点の数が粗いときは線形補間)。
- 塗り: その線と 0 の横線の間(`from`〜`to` の点と端の補間点で `path`)を、線の色のうすい塗り(`opacity` 0.25 くらい)で、線より先に描く。0 が目盛りの範囲の外なら、範囲の端までで切る。
- 接線: 点 (t, v) を通る傾き `slope` の直線を、グラフの枠(`plot` の x0〜x1・y0〜y1)の中だけ描く(`clipPath` か、枠の 4 辺との交点を計算)。破線ではなく細い実線(線と同じ色を少し暗く、または文字の色)と、点に小さな丸。
- 札: `text` を `placeMarkTexts` と同じ考え方で、点(接線)・塗りの中か上(面積)に置き、印の札と重ならないようにする。
- 読み上げ(`aria-label`)の文の後ろに「、接線: <text>」「、面積: <text>」を足す(text がないものは「接線」「面積」だけ)。
- y の範囲(`waveYRange`)は今のまま(接線は枠で切るので範囲を広げない)。

## テスト
数値は計画で試作した実測。単元の面 812(5 V・10 kΩ・100 µF。0.5 秒にスイッチ。τ = 1 秒。測定点 OUT と 電流)の想定解の図 `{ kind: 'wave', stage: 812, show: 'reference' }` で:
- `waveSlope(data, 'OUT', 1)` が 3.03(`toBeCloseTo(…, 2)`)、`waveSlope(data, 'OUT', 2)` が 1.115(`toBeCloseTo(…, 2)`)。
- `waveSlope(data, 'OUT', 1) × 1e-4` が、時刻 1 の `電流` の値(0.000303)と相対誤差 1% 以内。
- `waveArea(data, '電流', 0, 3)` が 0.000461(相対誤差 1% 以内。理論値 0.000459 との差は角の点の分)。`waveArea(data, '電流', 0, 0.4)` の絶対値が 1e-7 より小さい(スイッチ前は流れない)。
- 端: `waveSlope(data, 'OUT', 0)` と `(data, 'OUT', 3)` が有限の数。ない線の名前は Error。
- 検証: 面にない `probe`、`probes: ['OUT']` の図で `電流` の接線、`t: 3.1`、`from: 2, to: 1`、`tangents` 4 個、空の `areas`、17 文字の `text` が理由つきで不正。正しい図が通る。
- 描画(UI のテストの書き方に合わせる。純粋な部分を分けてよい): 枠の外へはみ出す接線が枠の中で切れる(端の点の座標が枠の内側)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)のスマホ幅で、`javascript_tool` で `/src/ui/screens/learnFigure.ts` の `figureEl` を import し、上の 812 の図に `tangents: [{ probe: 'OUT', t: 1, text: '傾き 3.0 V/s' }]` と、別の図(`probes: ['電流']`)に `areas: [{ probe: '電流', from: 0.5, to: 3, text: '電気の量 Q' }]` を付けて学ぶの画面に並べる。接線が点で曲線に触れ、枠の外に出ず、塗りが曲線の下に収まる。スクショはスマホ幅で 1 枚
- `docs/arch/ui-learn.md` の「書式・図」(波形の図の段落)に `tangents`・`areas`・`waveSlope`・`waveArea` を書き足す

## 対象外
「動かす」の波形への接線・面積、関数のグラフの図、章・単元のデータ。

## 実装メモ
- 812 は電圧と電流の測定点があるので、章の図にするときは `probes: ['OUT']` か `['電流']` が要る(接線・塗りも同じ図の線だけ)。テストの数値は試作どおりで通った。
- 札の色は文字色(`wv-note-text`)。面積の札は塗りの中(真ん中から順に)、入らなければ上。

