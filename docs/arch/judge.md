# アーキテクチャ 4 節 判定(src/judge)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 4. 判定(src/judge)

```ts
export type JudgeSpec =
  | { type: 'waveform'; tolerance: number; fromS?: number }                  // 面 1〜8。fromS は T49
  | { type: 'ripple'; fromS: number; tolerance: number; rippleMaxV: number } // 面 9・10
  | { type: 'oscillation'; fromS: number; tolerance: number }                // T49。周波数と振れ幅(位相は問わない)
  | { type: 'answer'; fromS?: undefined }                                    // T106。ブラックボックスの面。測るだけ
  | { type: 'logic'; inputs: string[]; rows: LogicRow[]; fromS?: undefined };  // T113。論理の面(真理値表)

export interface LogicRow { atS: number; in: (0 | 1)[]; out: (0 | 1)[] }   // in は inputs の順、out は測定点の順
export const LOGIC_HIGH_V = 3.5; export const LOGIC_LOW_V = 1.5; export const LOGIC_PRECISION_V = 0.5;
export interface LogicCell { v: number; bit: 0 | 1 | null; ok: boolean }  // JudgeResult.logic[行][測定点]
// Target.logicLevels?: number[][](行 × 測定点。想定解の各 atS に最も近いステップの電圧)

export interface OscillationStats { hz: number | null; pp: number }  // hz = null は発振していない

export interface Target {
  samples: Float64Array[];   // プローブごとの 200 点(グラフと waveform 判定用)
  average?: number;          // ripple 判定用: 想定解の判定区間の平均値
  oscillation?: { hz: number; pp: number }[];  // oscillation 判定用: 想定解のプローブごとの周波数と振れ幅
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

- waveform の E: 200 点で計算。分母は目標 200 点の (max − min)。それが 1e-6·max(1, |平均|) 未満なら |目標の平均| を分母にする。この決め方は `errorDenominator(target)`(`{ denom, fromSpan, span, mean }`)として export(グラフの帯 `bandHalfWidth` と `diagnose` が同じ値を使う)。
- waveform の `fromS`(T49): 200 点のうち時刻 tᵢ = i·T/199 が fromS 以上の点だけで E を出す(分母もその点の目標で決める)。区切りの番号は `windowStartIndex(n, totalS, fromS)`(export。グラフ・`diagnose` も使う)。
- ripple: プレイヤーの**全ステップ**のうち fromS 以降を使い、平均と (max − min) を求める。
- oscillation(T49): `measureOscillation(times, values, fromS): OscillationStats`(export、純粋)が全ステップの fromS 以降から 振れ幅 pp = max − min と、中間の高さ (max + min)/2 を下から上へ横切る時刻(線形補間)を集めて 周波数 = (回数 − 1)/(最後 − 最初) を出す。横切り 2 回未満は hz = null。`oscillationError(player, goal)`(export)= 発振していなければ 1、それ以外は 周波数・振れ幅の相対誤差の大きいほう。error はプローブごとの最大。
- passed = 誤差 ≤ tolerance(ripple は加えて ripple ≤ rippleMaxV)かつ short でない。
- logic(T113): 各行・各測定点で、`nearestStepIndex(times, atS)` のステップの電圧を `logicBit` で 1(3.5 V 以上)/ 0(1.5 V 以下)/ null(決まらない)にし、`out` と同じなら `ok`。passed = すべて ok(かつショートでない)、error = 合わないマス ÷ (行 × 測定点)、perProbe = 測定点ごとの合わない割合、`JudgeResult.logic`。星: clear = passed、precision = passed かつ全マスで |電圧 − `Target.logicLevels`| ≤ 0.5 V、cost は今まで。`logicVoltages(times, series, rows)` が目標(`getTarget`)とプレイヤーで共通。`validateStage` は rows 1 個以上・`in` が inputs と・`out` が probes と同じ長さ・atS が 0〜durationS を確かめる。**想定解の出力が out と合うこと**は面のテストで確かめる(`logicBit` を `getTarget(stage).logicLevels` に当てる。`src/judge/logicJudge.test.ts` が例)。手がかりは `diagnoseLogic`(合わない最初の行の「A=1, B=0 のとき OUT が 0.70 V(1 のはず。3.5 V 以上で 1)」、決まらないは「1.5〜3.5 V の間で 0 か 1 か決まりません」)。`closeness` は合えば 0、合わなければ 1 + error。
- answer(T106): `judge()` は `{ passed: false, error: 0, perProbe: [], short, stars: すべて false }` を返す(測定では合否を出さない。合否は UI の「答える」)。`diagnose` は手がかりを出さず、`closeness` は 0。
- stars.clear = passed。stars.precision = passed かつ 誤差 ≤ 0.01。stars.cost = passed かつ playerCost ≤ referenceCost。
- 部品が焼ける(T102。`src/stages/burn.ts`、純粋): `burnedParts(netlist, sim, dt, partOf): Burn[]`(`Burn = { partId; kind: 'resistor' | 'speaker' | 'led' | 'transistor' | 'fet' | 'opamp'; value; limit; what }`)。窓 = min(0.1 s, 観測時間)の移動平均(`maxMovingAverage`)の最大が `BURN_LIMITS`(抵抗の電力 > 1 W、LED の電流の絶対値 > 50 mA、トランジスタのベース > 50 mA・コレクタ > 500 mA、FET のドレイン > 1 A、オペアンプの出力 `<id>:out` の絶対値 > 50 mA(`BURN_LIMITS.opampOutA`。T194。`what` は `'output'`、文は「オペアンプの出力に 82 mA 流れて焼けました(限度 50 mA)」。論理ゲートの `:out` には付けない))を超えた部品。スピーカー(T194)は抵抗と同じ 1 W で、`partHeat` の第 5 引数 `speakerIds`(部品 id の集合。`evaluateBoard` が盤のスピーカーを渡す)に入る抵抗は `kind: 'speaker'`(文の部品名は「スピーカー」)にする。可変抵抗の `:aw`・`:wb` は `partIdOf` で部品 1 つにまとめる。`judge.passed` は変えず、`evaluateBoard` が `Evaluation.burned` に入れる(issues があれば空)。`burnText(b)` が手がかりの文。(T134 で)`Burn` に `atS`(窓の移動平均が限度を初めて超えた時刻。`firstOver(values, n, threshold)` の添字の `sim.times`)を足した。`partHeat(netlist, sim, dt, partOf): { burned; hot }` が本体で、部品ごとに割合が最大の量を代表にする。`hot`(`Hot = Burn`)は割合が `BURN_HOT_RATIO`(0.7)以上・1 以下の部品で、`atS` は限度 × 0.7 を初めて超えた時刻。`burnedParts` は `partHeat(...).burned` を返す。`Evaluation.hot` に入る(issues があれば空)。
