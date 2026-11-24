# T07: ステージ定義の仕組みと面 1〜5

## 目的
ステージを JSON で定義する仕組み(型・検証・目標波形の生成・盤面の評価)を作り、面 1〜5 のデータと想定解を入れる。

## 読むもの
- `docs/architecture.md` の 6(ステージ定義)・7 の `economy.ts` の部分
- `docs/spec.md` の「ステージ設計」「各面の測定条件」
- `src/board/model.ts`、`src/board/netlist.ts`、`src/judge/judge.ts`、`src/sim/types.ts`(型と公開関数だけ見ればよい)

## 作るもの
- `src/game/economy.ts`: architecture.md 7 の定数だけ(PRICES など)。進行ロジックは T15
- `src/stages/types.ts`: `StageDef`(`StageProbe` は `src/board/model.ts` から再エクスポート)
- `src/stages/validate.ts`: `validateStage(raw: unknown): StageDef`。不正なら理由つきで `Error`
  - GND マーカーがちょうど 1 つ、マーカーと固定部品が盤面内、固定部品が `fixed: true`
  - probes が存在するマーカー・固定部品(電流計)を指す
  - 想定解に固定部品が入っていない。想定解が `validateBoard` を通る(上限・許される値・盤面内)
- `src/stages/index.ts`: `getStage(id)`、`allStages()`。JSON を import して検証済みのものを返す
- `src/stages/target.ts`: `getTarget(stage): Target`(メモ化)。想定解 + 固定部品 → `boardToNetlist` → `simulate` → プローブを 200 点に間引く。ripple の面は fromS 以降の全ステップの平均を `average` に入れる。`referenceCost` は想定解の部品の PRICES の合計
- `src/stages/evaluate.ts`: architecture.md 6 の `evaluateBoard(stage, board)`。`validateBoard` → `boardToNetlist` → `simulate` → `judge`
- `src/stages/data/stage01.json` 〜 `stage05.json`
- テスト: `src/stages/stages.test.ts`(面ごとの仕様値チェックと抜け道。T08 で面 6〜10 を足す)

## 各面のデータ
盤面はすべて `cols: 7, rows: 9`(縦長のスマホ向け)。マーカーと部品の座標は自由に決めてよいが、想定解が見やすく収まる配置にする。

| 面 | title | 測定 | 観測 | limits | allowedValues | その他 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 電池をつなぐ | OUT の電圧 | 1 s | battery 1 | battery: 1.5/3/5/9 | 想定解: 1.5 V 電池の正極を OUT、負極を GND |
| 2 | 電圧を分ける | OUT の電圧 | 1 s | battery 1, resistor 2 | battery: 9 | 想定解: 9 V → 20 kΩ → OUT → 10 kΩ → GND |
| 3 | 電流を決める | 固定の電流計 | 1 s | battery 1, resistor 2 | battery: 9, resistor: 1800 | 固定部品: 電流計(b 端子が GND)。想定解: 9 V → 1.8 kΩ 2 本の並列 → 電流計 a |
| 4 | 2つの電圧 | OUT1 と OUT2 の電圧 | 1 s | battery 1, resistor 4 | battery: 9 | 想定解: 9 V → 2 kΩ → OUT1 → 1 kΩ → OUT2 → 3 kΩ → GND |
| 5 | スイッチで切り替える | OUT の電圧 | 3 s | battery 1, resistor 3, switch 1 | battery: 9 | switchEvents.switch: t = 1 で閉。debut: switch 1。想定解: 9 V → スイッチ → 20 kΩ → OUT → 10 kΩ → GND |

- judge はすべて `{ type: 'waveform', tolerance: 0.05 }`
- `goal` は設計書の「目標と条件」をプレイヤー向けに短くした文。答え(想定解)は書かない
- `circuitName` と `hint` の例(言い回しは調整してよい)
  - 1: 直流電源 /「電池の電圧がそのまま OUT に出ます」
  - 2: 分圧回路 /「OUT = 9 V × 下の抵抗 ÷ (上 + 下)」
  - 3: オームの法則と並列抵抗 /「電流 = 電圧 ÷ 抵抗。並列にすると 1/R = 1/R₁ + 1/R₂ で抵抗が小さくなる」
  - 4: 多段の分圧回路 /「抵抗を 3 つ直列にすると、つなぎ目ごとに違う電圧が取り出せる」
  - 5: スイッチ付き分圧回路 /「スイッチが閉じるまで電流は流れない」

## 受け入れ基準(すべてテストにする)
- [ ] 5 面すべて `validateStage` を通る
- [ ] 仕様値チェック(目標波形の値): 面 1 = 1.5 V、面 2 = 3.0 V、面 3 = 10.0 mA、面 4 = 6.0 V と 4.5 V(いずれも ±1%)。面 5 は t < 1 s で 0.01 V 未満、t > 1 s で 3.0 V(±1%)
- [ ] 想定解 + 固定部品を `evaluateBoard` に通すと `issues` が空、passed、星 3 つ
- [ ] 抜け道: 面 2 と面 5 で 3 V の電池は `issues` が出る。面 3 で 910 Ω の抵抗は `issues` が出る。面 3 で 1.8 kΩ を 1 本だけ(5 mA)は passed でない。面 5 でスイッチを使わず直結すると passed でない
- [ ] 上限超え(面 2 に抵抗 3 本)で `issues` が出る
- [ ] `npm run check` が成功する

仕様値が合わないときは、データの数値を勝手に変えずに実測値を「実装メモ」に書いてユーザーに確認する。

## 対象外
- 面 6〜10(T08)
- 進行・報酬のロジック(T15)

## 実装メモ
- 仕様値はすべてデータの数値のまま合った(面 1 = 1.5 V、面 2 = 3.0 V、面 3 = 10.0 mA、面 4 = 6.0 / 4.5 V、面 5 = 0 → 3.0 V)。電池の内部抵抗 0.1 Ω の影響は 1% よりずっと小さい。
- `StageDef` は `board.cols/rows` を持つので `validateBoard` に直接渡せない。`constraintsOf(stage)`(`types.ts`)で組み替える。
- 想定解のコストは面 1 = 10、面 2 = 20、面 3 = 20、面 4 = 25、面 5 = 40(`boardCost` は `src/stages/cost.ts`)。
- `debut` は面 5 の switch 1 だけ入れた(面 1〜4 はなし。電池・抵抗は INITIAL_INVENTORY と T15 の扱い)。
- JSON は盤面 7×9、部品は縦置き(rot 90)で左の電池 + 右の直列/並列。`evaluateBoard` は固定部品が欠けていても `withFixedParts` で補う。
