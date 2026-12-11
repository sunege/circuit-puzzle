# T05: 判定と星

## 目的
シミュレーション結果と目標波形を比べ、クリアと星 3 つを決める関数を作る。

## 読むもの
- `docs/architecture.md` の 4(判定)
- `docs/spec.md` の「判定と評価」
- `src/sim/types.ts`、`src/sim/probe.ts`

## 作るもの
- `src/judge/judge.ts`: architecture.md 4 の `JudgeSpec` `Target` `JudgeInput` `JudgeResult` `judge()`
- `src/judge/judge.test.ts`
  - テスト用に `SimResult` を手で組み立てるヘルパー(時刻配列と節点電圧を与える)をテストファイル内に作る。シミュレータは呼ばない

## 仕様
- waveform
  - プローブごとに `readProbe` → `sampleUniform`(200 点)→ 目標の `samples[i]` と比べて E を出す
  - 分母 = 目標 200 点の (max − min)。これが 1e-6·max(1, |目標の平均|) 未満なら |目標の平均| を分母にする。それも 0 なら分母 1
  - `error` = プローブごとの E の最大。`perProbe` = 各プローブの E
- ripple
  - プローブは 1 つだけ。プレイヤーの全ステップのうち時刻 ≥ fromS の値を使う
  - `average` = 平均、`ripple` = 最大 − 最小、`error` = |average − target.average| / |target.average|
  - passed は error ≤ tolerance かつ ripple ≤ rippleMaxV
- 共通: `short` = `result.short !== null`。short なら passed = false
- stars: clear = passed、precision = passed かつ error ≤ 0.01、cost = passed かつ playerCost ≤ target.referenceCost

## 受け入れ基準(すべてテストにする)
- [ ] 目標と同じ波形 → E = 0、passed、星 3 つ
- [ ] 振り幅の 4% ずらした波形 → passed、precision なし
- [ ] 振り幅の 6% ずらした波形 → passed でない
- [ ] 直流(目標が一定 3 V)で出力 3.1 V → E ≈ 0.0333、passed
- [ ] プローブ 2 つ: 片方が完全一致、もう片方が 6% ずれ → passed でない、error = 大きい方
- [ ] short のある結果 → 波形が一致していても passed でない
- [ ] ripple: 平均が目標の 3% 以内・ripple が上限以下 → passed。ripple が上限超え → passed でない。fromS より前の大きな揺れは無視される
- [ ] playerCost が referenceCost を超えると cost の星だけ取れない
- [ ] `npm run check` が成功する

## 対象外
- 目標波形の生成(T07)

## 実装メモ
- architecture.md 4 のインターフェースをそのまま実装した(型・仕様の変更なし)。
- ripple の目標平均が 0 のときは、割らずに |average| をそのまま error とした(仕様に明記なし)。
- ripple は probes が 1 つでない、`target.average` がない、fromS 以降のステップがない場合は例外を投げる。
- テストの目標 200 点は `sampleUniform` で作ること(厳密な時刻で作ると 1 ms 刻みへの丸めで E が 0 にならない)。T07 の目標生成も同じ方法を使う。
