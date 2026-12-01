# T139: 抵抗の熱雑音(実験室)

## 目的
オペアンプの入力を大きな抵抗でつなぐと、抵抗の熱雑音が増幅されて出力に出ます。これを実験室で見られるようにします。実験室の設定に「熱雑音」を足し、「あり」のときは、すべての抵抗に熱雑音の電流源を並べて計算します。面(ふつうの面・自作の問題)では使いません。

## 読むもの
- `docs/architecture.md` の 3 章(シミュレータ。`simulate`・`SimOptions`)、6 章(実験室の設定 `LabSettings`・`parseLabSettings`・`labStageFor`)、10「第 8 回の改善」
- `src/sim/transient.ts`、`src/sim/types.ts`(`SimOptions`)、`src/sim/noise.ts`(T138 の `mix32`・`noiseGauss`)、`src/sim/stamps.ts`(`stampCurrent`)
- `src/stages/lab.ts`、`src/stages/types.ts`(`StageDef`)、`src/stages/validate.ts`(395 行。足して 400 行を超えるなら、先に分ける)
- `src/stages/evaluate.ts`、`src/stages/labRefine.ts`、`src/stages/custom.ts`(`labStageFor(input.settings)`)
- `src/ui/screens/labSettingsSheet.ts`

## 作るもの

### シミュレータ(`src/sim/transient.ts`・`types.ts`)
- `SimOptions` に `thermalNoise?: { seed: number; kelvin?: number }` を足す。`kelvin` の省略は 300。
- 定数 `BOLTZMANN = 1.380649e-23` を足す(置き場所は `noise.ts`)。
- `thermalNoise` があるとき、`elements` の並びの添字 j の抵抗(`kind: 'resistor'`・`ohms > 0`。可変抵抗の半分も抵抗の要素なので入る)ごとに、次を決める。
  - 列: `stream = mix32(seed + Math.imul(j + 1, 0x9e3779b9))`
  - 強さ: `sigma = √(2·k·T / (R·dt))`。ステップの間は一定で、片側の電力密度 4kT/R・帯域 1/(2·dt) の白い雑音にあたる。
- ステップ n では、`i = sigma · noiseGauss(stream, n)` を求める。抵抗を書く(`stampResistor`)ときに、`stampCurrent(sys, el.a, el.b, i)` で並列の電流源として書く。
  - 素子の状態の反復(同じステップの中の繰り返し)では、同じ i を使う。
  - 記録する抵抗の電流(a → b)は `(v_a − v_b)/R + i` にする(配線の電流の計算で、キルヒホッフの法則を保つため)。
- `thermalNoise` がなければ、今と 1 ビットも変わらないこと(既存のテストがすべて通る)。
- 刻み dt が変わると、雑音の帯域が変わる。波形で見える大きさは √(1/dt) で変わるが、密度(FFT の床)は変わらない。

### 実験室の設定
- `LabSettings` に `noise?: true` を足す。
  - `parseLabSettings`: `noise` が省略なら入れない。`true` なら入れる。それ以外の値なら、今と同じく `undefined`(設定ごと読まない)。
  - 保存・回路ファイル(T95)・共有の URL(T96)は `parseLabSettings` を通るので、そのまま往復する。`labFile.test.ts` に往復のテストを 1 つ足す。
- `StageDef` に `thermalNoise?: true` を足す。`labStageFor` は `settings.noise` のときだけ入れる。`validate.ts` は「省略か true」、「true なら `lab: true` も必要」を確かめる。
- `custom.ts`: 自作の問題は熱雑音なしで作る。`labStageFor` に渡す前に `noise` を外す(`const { noise: _n, ...rest } = input.settings`)。
- `evaluateBoard`(`evaluate.ts`)と、細かく計算し直す `labRefine.ts`: `stage.thermalNoise` なら `simulate` に `thermalNoise: { seed: 1 }` を渡す(省略可能なプロパティは、条件付きのスプレッドで足す)。
- 周波数特性(`sweep.ts`)・目標の計算(`target.ts`)・部品カードの見本には渡さない。
- 設定のシート(`labSettingsSheet.ts`)に「熱雑音」の行を足す。
  - 選択肢は「なし」「あり」。`applyLabSettings(store, …)` で切り替える。「なし」は `noise` を持たない形にする。
  - 下に説明を 1 行出す: 「抵抗が出す小さな雑音(熱雑音)を計算に入れます。µV ほどなので、オペアンプで大きくして FFT で見てください」。

### 記録
- architecture.md の 3 章に `SimOptions.thermalNoise` と式、6 章に `LabSettings.noise` と `StageDef.thermalNoise` を書き足す。10「第 8 回の改善」の T139 を「実装済み」にする。

## テスト(数値は Opus の試作の実測。`src/sim/thermalNoise.test.ts`)
k = 1.380649e-23、T = 300 です。
- **抵抗 1 つ**: `{ nodeCount: 2, elements: [{ kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1e4 }] }` を `{ duration: 2, dt: 2e-4, thermalNoise: { seed: 1 } }` で計算する。節点 1 の実効値 ≈ 0.640 µV(理論値 √(4kTR/(2dt)) = 0.644 µV。相対誤差 3%)。
- **非反転増幅**(nodeCount 4。要素はこの順):
  - `rp`(a 1・b 0・1 MΩ)
  - `rg`(a 2・b 0・1 kΩ)
  - `rf`(a 3・b 2・1 MΩ)
  - `opamp u`(plus 1・minus 2・out 3)

  | duration・dt | + 入力(節点 1)の実効値 | 出力(節点 3)の実効値 |
  | --- | --- | --- |
  | 2 s・2e-4 | 6.40 µV(理論 6.44) | 6.351 mV |
  | 0.1 s・1e-5 | 28.63 µV(理論 28.78) | 28.400 mV |
  | 0.01 s・1e-6 | 90.54 µV(理論 91.02) | 89.810 mV |

  どれも相対誤差 3%。`warnings` は空。
- 同じ回路で `thermalNoise` なしなら、出力はすべて 0。
- 同じ seed なら同じ結果、seed 2 なら違う結果。
- `parseLabSettings({ durationS: 2, cols: 15, rows: 13, noise: true })` → `noise: true` 入り。`noise: false` → undefined。`noise` なし → `'noise' in result` が false。
- `labStageFor({ …, noise: true }).thermalNoise === true`。自作の問題の面には `thermalNoise` がない。

## 受け入れ基準(プレビューで確かめる)
- [x] 実験室の設定に「熱雑音」の行がある。「あり」にして、保存・読み込み・共有の URL で設定が残る
- [x] 観測時間 0.1 秒で非反転増幅を組む: + を 1 MΩ で GND、− を 1 kΩ で GND、出力から − へ 1 MΩ、OUT1 を出力につなぐ。熱雑音「あり」で出力すると、自動測定の実効値が約 28 mV(±10%)。初めの盤の信号源 1 Hz が残っていて、刻みが 1e-5 秒になる場合の値
- [x] 同じ回路のスペクトル(FFT)で、平らな雑音の床が見える。+ の 1 MΩ を 100 kΩ にすると、出力の雑音が約 1/√10 に下がる
- [x] 熱雑音「なし」に戻すと、出力が 0 V の直線に戻る
- [x] 面(ふつうの面)と自作の問題の結果は変わらない(全 68 面のテストと e2e の数字が同じ)
- [x] `npm run check` が成功する

## 対象外
- オペアンプ自身の雑音・周波数の上限(今のオペアンプは理想に近く、雑音は計算の刻みで決まる上限まで平らに増幅される。実物では帯域で落ちる)
- 温度を選ぶこと(300 K に固定)
- 種を変えて何度も計算し平均すること(次回以降の候補)

## 実装メモ
- `sim/noise.ts` に `BOLTZMANN`・`thermalSources`、`transient.ts` はステップごとに `thermalAmps[j]` を抵抗に並列の電流として書く。validate.ts はちょうど 400 行。
- 設定のシートに「熱雑音」の行(入り直す)。テストは thermalNoise.test.ts(チケットの数値どおりに通った)。
- プレビュー: 100 ms・非反転増幅(1 MΩ/1 kΩ/1 MΩ)で OUT1 実効値 28.5 mV、+ を 100 kΩ で 9.07 mV(1/√10)、FFT の床は平ら、「なし」で 0 V・保存の settings から noise が消える。共有 URL・回路ファイルは単体テストのみ。
