# T307: 速い波のグラフ(`fastWave`)

## 目的
DC-DC の面(T308〜T310)は 1 kHz で刻む波を 0.2〜0.3 s 観測する。200 点のグラフでは点が周期の途中にばらばらに落ちて、SW のような刻む波がでたらめな線に見える。面に `fastWave: true` を付けると、出力・直前・試し・オシロの線を、キャリアのある面(T219)と同じ「200 列ごとの最小〜最大の縦の線の束」で描くようにする。仕様は `docs/spec/3.64-dcdc.md` の「速い波のグラフ」。

## 読むもの
- `docs/spec/3.64-dcdc.md` の冒頭の箇条書き(「速い波のグラフ」まで)
- `docs/arch/stages.md` の `StageDef`、`docs/arch/ui-graph.md` の「実験室の帯」「キャリアのある面」、`docs/arch/ui-graph-measure.md` のオシロ(grep `scopeTraces`)
- `src/ui/graph.ts`(`envBands`・`trace` の `envCols` のあたり)、`src/ui/graphLab.ts` の `traceSeries`、`src/ui/graphScope.ts`、`src/stages/validate.ts`(または `validateCheck.ts`)

## 作るもの
- `StageDef.fastWave?: true`。`validateStage` は judge が `waveform` 以外なら拒否する(`fastWave は waveform の面だけ`)。実験室・自作・単元の面には付けられない
- `renderGraph`: `fastWave` の面では、出力・直前・試しの線を `traceSeries` の `envCols = ENVELOPE_BINS` で取り、キャリアのある面と同じ縦の線の束で描く。縦軸の範囲は min・max の両方を入れる
- オシロの線(`scopeTraces`)も、`fastWave` の面では同じ 200 列の最小〜最大で描く(CH1・CH2 の色はそのまま)
- 目標の破線・許容幅の帯・判定・結果シートの判定の数字は変えない(目標は今の 200 点の線のまま)
- 判定区間の拡大(`judgeZoom`)・電圧の拡大・カーソルの点の読みは、キャリアのある面と同じ扱いにそろえる(点の読みを出さないならそれに合わせる。迷ったら実装メモに書く)
- テスト: `fastWave` を付けたテスト用の面(既存の waveform の面に 1 kHz の方形波の信号源を足したものなど。`withoutKit` のような小さな関数を `kitFixture.ts` の近くに置いてよい)で、出力の線が `EnvSeries`(min・max を持つ)になること、付けない面は今の 200 点の線のままであること、`validateStage` の拒否
- `docs/arch/stages.md`(`StageDef`)・`docs/arch/ui-graph.md`(キャリアのある面の段落の後)に 2〜3 行ずつ書く

## 受け入れ基準
- [x] `npm run check` が通り、触ったファイルが 400 行以下
- [x] プレビュー: 実験室で 1 kHz の方形波を 0.2 s 観測した線(今の実験室の帯)と見比べられるよう、テスト用の面(または一時的に `fastWave` を付けた既存の面)で、出力が帯で描かれることをスクショ 1 枚で確かめる(確かめたら一時的な変更は戻す)
- [x] `fastWave` のない面のグラフは変わらない(既存のグラフのテストが通る)

## 対象外
- DC-DC の面そのもの(T308〜T310)、目標を帯で描くこと、判定の変更

## 実装メモ

- キャリアのある面と同じ扱い(`banded`): 時刻の線の丸は出るが、点の読みの札は出さない。判定区間の拡大は ripple だけなので関係なし。電圧の拡大は min・max が効く。
- テスト用の面は `kitFixture.ts` の `fastWaveStage(fast)`(面 56 の入力を 1 kHz の方形波に)。テストは `ui/graphFastWave.test.ts`。
- 目標は 200 点のままなので、目標そのものが 1 kHz で刻む面では破線・許容幅の帯が折り返して見える(115〜120 の OUT は滑らか)。
