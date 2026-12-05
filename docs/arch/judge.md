# アーキテクチャ 4 節 判定(src/judge)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 4. 判定(src/judge)

```ts
export type JudgeSpec =
  | { type: 'waveform'; tolerance: number; fromS?: number; precision?: number } // 面 1〜8。precision は精度の星の誤差の上限(省略 0.01。面 88〜91 は 0.08。T225)
  | { type: 'ripple'; fromS: number; tolerance: number; rippleMaxV: number } // 面 9・10
  | { type: 'oscillation'; fromS: number; tolerance: number }                // 周波数と振れ幅(位相は問わない)
  | { type: 'envelope'; tolerance: number; fromS?: number }                  // キャリアのある面(T219)。200 区間ごとの最大・最小
  | { type: 'answer'; fromS?: undefined }                                    // ブラックボックスの面。測るだけ
  | { type: 'logic'; inputs: string[]; rows: LogicRow[]; fromS?: undefined };  // 論理の面(真理値表)

export interface LogicRow { atS: number; in: (0 | 1)[]; out: (0 | 1)[] }   // in は inputs の順、out は測定点の順
export const LOGIC_HIGH_V = 3.5; export const LOGIC_LOW_V = 1.5; export const LOGIC_PRECISION_V = 0.5;
export interface LogicCell { v: number; bit: 0 | 1 | null; ok: boolean }  // JudgeResult.logic[行][測定点]
// Target.logicLevels?: number[][](行 × 測定点。想定解の各 atS に最も近いステップの電圧)

export interface OscillationStats { hz: number | null; pp: number }  // hz = null は発振していない

export interface Target {
  samples: Float64Array[];   // プローブごとの 200 点(グラフと waveform 判定用)
  average?: number;          // ripple 判定用: 想定解の判定区間の平均値
  oscillation?: { hz: number; pp: number }[];  // oscillation 判定用: 想定解のプローブごとの周波数と振れ幅
  envelope?: EnvelopeBins[]; // envelope 判定用: プローブごとの { hi; lo }(想定解の生の値の 200 区間ごとの最大・最小)
  referenceCost: number;     // 想定解の合計コイン(固定部品を除く)
}

export interface JudgeInput {
  spec: JudgeSpec;
  target: Target;
  result: SimResult;         // プレイヤー回路の結果
  probes: Probe[];
  playerCost: number;
}

export interface JudgeResult {
  passed: boolean;
  error: number;             // waveform: プローブごとの E の最大 / ripple: |平均 − 目標| / 目標 / oscillation: 下記
  perProbe: number[];        // waveform・oscillation はプローブごと。ripple では [error]
  ripple?: number;           // ripple のみ(V)
  average?: number;          // ripple のみ(V)
  oscillation?: OscillationStats[]; // oscillation のみ。プレイヤーのプローブごとの値
  short: boolean;
  stars: { clear: boolean; precision: boolean; cost: boolean };
}

export function judge(input: JudgeInput): JudgeResult;
```

- **waveform**: E は 200 点で計算。分母は目標 200 点の (max − min)。それが 1e-6·max(1, |平均|) 未満なら |目標の平均|。`errorDenominator(target)`(`{ denom, fromSpan, span, mean }`)として export(グラフの帯 `bandHalfWidth` と `diagnose` も同じ値を使う)。
  - `fromS`: 時刻 tᵢ = i·T/199 が fromS 以上の点だけで E を出す(分母もその点の目標)。区切りは `windowStartIndex(n, totalS, fromS)`(export。グラフ・`diagnose` も使う)。
- **envelope**(T219。キャリアのある面): `judge/envelope.ts` の純粋関数 `envelopeBins(times, values, durationS, bins): EnvelopeBins`(`{ hi; lo }`。区間 i は [i·T/bins, (i+1)·T/bins)、最後の区間は T を含む。ステップの入らない区間は中央の時刻の線形補間で hi = lo)。
  - `ENVELOPE_BINS` = 200。`getTarget` と `judge` が同じ関数で想定解・プレイヤーの生の値から作る(T = シミュレーションの最後の時刻)。
  - `envelopeError(player, goal, from = 0)` = √(Σ((hiP − hiT)² + (loP − loT)²) / (2·区間の数)) ÷ 分母。分母は目標の hi と lo を並べて `errorDenominator`(= hi の最大 − lo の最小。平らなら |平均|)。
  - `fromS`: `envelopeStartBin(bins, totalS, fromS)`(= `windowStartIndex(bins + 1, …)`。始まりの時刻が fromS 以上の最初の区間)以降の区間だけ。error はプローブごとの最大。星は waveform と同じ(精度は `precision`、省略は 0.01。`precisionLimit(spec)`。T225)。
  - 手がかり(`diagnose`)の文はまだなく、close(誤差 ≤ 2 × tolerance)だけ。
- **ripple**: プレイヤーの全ステップのうち fromS 以降の平均と (max − min) を使う。
- **oscillation**: `measureOscillation(times, values, fromS): OscillationStats`(export、純粋)が fromS 以降の振れ幅 pp = max − min と、中間の高さ (max + min)/2 を下から上へ横切る時刻(線形補間)から 周波数 = (回数 − 1)/(最後 − 最初) を出す。横切り 2 回未満は hz = null。
  - `oscillationError(player, goal)`(export)= 発振していなければ 1、ほかは 周波数・振れ幅の相対誤差の大きいほう。error はプローブごとの最大。
- passed = 誤差 ≤ tolerance(ripple は加えて ripple ≤ rippleMaxV)かつ short でない。
- stars.clear = passed。stars.precision = passed かつ 誤差 ≤ 0.01。stars.cost = passed かつ playerCost ≤ referenceCost。
- **logic**(T113): 各行・各測定点で、`nearestStepIndex(times, atS)` のステップの電圧を `logicBit` で 1(3.5 V 以上)/ 0(1.5 V 以下)/ null にし、`out` と同じなら `ok`。
  - passed = すべて ok(かつショートでない)。error = 合わないマス ÷ (行 × 測定点)。perProbe = 測定点ごとの合わない割合。`JudgeResult.logic` に各マス。
  - 星: clear = passed、precision = passed かつ全マスで |電圧 − `Target.logicLevels`| ≤ 0.5 V、cost は共通。
  - `logicVoltages(times, series, rows)` を目標(`getTarget`)とプレイヤーで共通に使う。
  - `validateStage` は rows 1 個以上・`in` が inputs と・`out` が probes と同じ長さ・atS が 0〜durationS を確かめる。想定解の出力が out と合うことは面のテストで確かめる(例: `src/judge/logicJudge.test.ts`)。
  - 手がかりは `diagnoseLogic`(合わない最初の行。例「A=1, B=0 のとき OUT が 0.70 V(1 のはず。3.5 V 以上で 1)」)。`closeness` は合えば 0、合わなければ 1 + error。
- **answer**(T106): `judge()` は `{ passed: false, error: 0, perProbe: [], short, stars: すべて false }` を返す(合否は UI の「答える」)。`diagnose` は手がかりを出さず、`closeness` は 0。
- **部品が焼ける**(T102。`src/stages/burn.ts`、純粋): `burnedParts(netlist, sim, dt, partOf): Burn[]`。`Burn = { partId; kind: 'resistor' | 'speaker' | 'led' | 'transistor' | 'fet' | 'opamp' | 'multiplier' | 'delay'; value; limit; what; atS }`。
  - 窓 = min(0.1 s, 観測時間)の移動平均(`maxMovingAverage`)の最大が `BURN_LIMITS` を超えた部品。限度: 抵抗の電力 1 W、LED の電流 50 mA、トランジスタのベース 50 mA・コレクタ 500 mA、FET のドレイン 1 A、オペアンプの出力 `<id>:out` 50 mA(`opampOutA`。論理ゲートの `:out` には付けない)。
  - `partHeat` の第 5 引数 `speakerIds`(`evaluateBoard` が盤のスピーカーを渡す)に入る抵抗は 1 W で `kind: 'speaker'`。可変抵抗の `:aw`・`:wb` は `partIdOf` で部品 1 つにまとめる。
  - `partHeat(netlist, sim, dt, partOf): { burned; hot }` が本体で、部品ごとに割合が最大の量を代表にする。`burnedParts` は `.burned` を返す。`hot`(`Hot = Burn`)は割合が `BURN_HOT_RATIO`(0.7)以上 1 以下の部品。`atS` は限度(hot は限度 × 0.7)を初めて超えた時刻(`firstOver`)。
  - `judge.passed` は変えない。`evaluateBoard` が `Evaluation.burned`・`Evaluation.hot` に入れる(issues があれば空)。手がかりの文は `burnText(b)`。
