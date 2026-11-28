# T113: 論理の判定(真理値表)

## 目的
論理の面のために、入力の組み合わせごとに出力が 0 か 1 かを調べる判定と、その真理値表の見せ方を作る。

## 読むもの
- `docs/architecture.md` の 4(判定)・6・8.5・8.6・10「第 3 回の拡張」の「判定の拡張」・10「第 6 回の拡張」の「論理の判定」
- `src/judge/judge.ts`・`src/judge/judge.test.ts`、`src/stages/target.ts`・`src/stages/validate.ts`・`src/stages/diagnose.ts`、`src/ui/screens/graphStatus.ts`・`src/ui/screens/result.ts`・`src/ui/screens/measureController.ts`、`src/ui/oscillationParts.ts`(判定ごとの見出しの例)

## 作るもの
- **型**: `JudgeSpec` に `{ type: 'logic'; inputs: string[]; rows: { atS: number; in: (0 | 1)[]; out: (0 | 1)[] }[] }`(`in` は `inputs` の順、`out` は測定点の順)。定数 `LOGIC_HIGH_V = 3.5`・`LOGIC_LOW_V = 1.5`・`LOGIC_PRECISION_V = 0.5`。`validateStage` が形を確かめ(rows 1 個以上、長さがそろう、atS が観測時間の中)、さらに**想定解の出力が rows の out と合うこと**を面のテストで確かめる。
- **目標**: `Target.logicLevels?: number[][]`(rows × 測定点。想定解の、各 atS に最も近いステップの電圧)。
- **判定**: 各行・各測定点で、プレイヤーの電圧が 3.5 V 以上なら 1、1.5 V 以下なら 0、その間は null(決まらない)。
  - `passed` = すべてが `out` と同じ。`error` = 合わない数 ÷ (行 × 測定点)、`perProbe` は測定点ごと。
  - 星: 精度 = 合格かつ全部で |電圧 − logicLevels| ≤ 0.5 V。コストは今まで。
  - `JudgeResult.logic?: { v: number; bit: 0 | 1 | null; ok: boolean }[][]`。
- **手がかり**(`diagnose.ts`): 合わない最初の行を「A=1, B=0 のとき OUT が 0.70 V(1 のはず。3.5 V 以上で 1)」のように。決まらない電圧なら「1.5〜3.5 V の間で 0 か 1 か決まりません」。
- **見せ方**: logic の面では、グラフの右上(か、グラフの下の 1 行の代わり)に真理値表を出す: 列は入力の名前・測定点の名前、行ごとに 0/1。「出力」のあとは測定点の欄に測った電圧と ✓ / ✗(決まらないは ?)。測る前は期待の 0/1 だけ。375×812 で入ること(入らなければたためるようにする)。グラフの目標の線・判定の帯は今の waveform と同じように描いてよい(帯は描かない)。結果シートにも同じ表。
- architecture.md の 4・8.5・8.6 を書き換え、10 の T113 を「実装済み」にする。

## テスト
- 試しの面(5 V なし、A・B は 0/5 V の方形波 A 0.5 Hz・B 1 Hz、観測 2 s、rows は t = 0.25・0.75・1.25・1.75 で AB = 11・10・01・00): ダイオード 2 個の OR(OUT → 100 kΩ → GND)は OUT 4.300・4.300・4.300・0.000 V で、out 1・1・1・0 に合格、精度の星あり(想定解が同じ回路)。
- out を AND(1・0・0・0)にした面では不合格で error 0.5、手がかりの先頭が 2 行目。
- 2.5 V を返す回路は null で不合格。
- 方形波の約束(t = 0 で高い)と行の時刻で、入力が期待どおり(A の電圧が 0.25・0.75 s で 5 V、1.25・1.75 s で 0 V)。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビュー(試しの面を一時的に登録してよい。コミットしない)で、測る前に期待の表、測ったあと ✓ / ✗ と電圧が出る
- [ ] `npm run check` が成功する

## 対象外
- 論理の面(T114 以降)

## 実装メモ
- 仕様どおり。`judge.ts` に `LogicRow`・`LogicCell`・`logicBit`・`nearestStepIndex`・`logicVoltages`、`diagnose.ts` に `diagnoseLogic`、UI は `ui/logicTable.ts`(`buildLogicTable`・`createLogicPanel`)。`MeasureController.onHints` に測定と状態を第 2・3 引数で足して表を更新(measureController は 398 行のまま)。
- 面の JSON: `"judge": { "type": "logic", "inputs": ["A","B"], "rows": [{ "atS": 0.25, "in": [1,1], "out": [1] }, …] }`。out の長さ = probes の数。入力の方形波は fixedParts の acSource(amplitude 2.5・offset 2.5・wave square・hz 0.5 / 1)。
- テスト: `src/judge/logicJudge.test.ts` に試しの OR の面(rawStage → validateStage → evaluateBoard → ev.judge.logic、想定解の出力は `getTarget(stage).logicLevels` を `logicBit` に通して out と比べる)。面を足すテストはこれをまねる。
- 結果シートの星の説明は logic だけ「すべての行が一致」「電圧が想定解の ±0.5 V 以内」(`starItems` の第 3 引数)。375×812 で表はグラフの上に収まる(4 行。それ以上は表が 96px でスクロール)。プレビューで試しの面(stage58.json を一時差し替え)を確かめ、戻した。

