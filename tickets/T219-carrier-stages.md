# T219: キャリアのある面(刻み 1e-6・包絡線の判定とグラフ・落ち着いてからの音)

## 目的
ワールド 11「AM ラジオ」の準備。キャリア(数 kHz)の振動を含む面を、パズルの面として遊べるようにする。今の判定(waveform)とグラフは観測時間を 200 点に間引くので、0.03 秒に 150〜240 周期あるキャリアは点がばらばらに見える。仕様は `docs/spec.md` の「AM ラジオの面(フェーズ 3.38)」の「新しい判定 envelope」「落ち着くまで」。

## 読むもの
- `docs/spec.md` の「AM ラジオの面(フェーズ 3.38)」
- `docs/arch/judge.md`、`src/judge/judge.ts`(`JudgeSpec`・`Target`・`waveformError`・`windowStartIndex`)
- `src/stages/target.ts`(`getTarget`)、`src/stages/types.ts`(`ALLOWED_DT_S`)、`src/stages/validateCheck.ts`(dtS の検証)、`src/stages/validate.ts`
- `src/ui/graph.ts`(`renderGraph`。目標の 200 点・出力の `traceSeries`。実験室は `envCols` で区間ごとの最小〜最大を描いている)
- `src/ui/soundBuffer.ts`(`toSoundSamples`)、`src/ui/screens/ampSoundButtons.ts`、`src/ui/speakerSound.ts`
- `docs/arch/ui-graph.md`・`docs/arch/stages.md`(sound)・`docs/arch/ui-lab-learn.md` の音の面

## 作るもの
- **刻み**: `ALLOWED_DT_S` に 1e-6 を足す。パズルの面のステップ数(durationS / dtS)は 30000 以下(検証で拒む)。
- **判定 `envelope`**: `JudgeSpec` に `{ type: 'envelope'; tolerance: number; fromS?: number }`。
  - `Target.envelope?: { hi: Float64Array; lo: Float64Array }[]`(プローブごと)。想定解の生の値を、観測時間を等分した 200 区間ごとの最大・最小にしたもの(区間 i は [i·T/200, (i+1)·T/200)。最後の区間は T を含む)。`getTarget` が envelope の面で作る(`samples` は今までどおり作る)。
  - 誤差(プローブごと)= √(Σ((hiP − hiT)² + (loP − loT)²) / (2·区間の数)) ÷ (目標の hi の最大 − lo の最小)。区間は fromS 以降(`windowStartIndex` と同じ区切り方)。分母が 0 に近いときは waveform の `errorDenominator` に合わせる。
  - 合格は誤差 ≤ tolerance。精度の星は今と同じ 0.01。短絡・コインの星は今と同じ。
  - プレイヤーの包絡線も同じ関数で生の値から作る(純粋な関数 `envelopeBins(times, values, durationS, bins)` を `judge.ts` か新しいファイルに)。
- **グラフ**(envelope の面だけ。ほかの面は今のまま):
  - 目標は、上の包絡線と下の包絡線の間を薄く塗った帯(今の目標の線の色)。許容の帯は描かなくてよい。
  - 出力・試しの線は、実験室と同じく区間ごとの最小〜最大(縦の線の束)で描く。
  - 判定区間(fromS)の印は今と同じ。
- **音**: 音の面で judge に fromS があれば、「🔊 目標」「🔊 出力」は fromS 以降の波だけをくり返して鳴らす(落ち着く前の波をくり返すとプツプツ鳴るため)。fromS のない今の面は変わらない。
- **重さの確認**: 3 万ステップの面で、置く・動かすたびの試し(live)、再生、電位の色、電流の流れ、グラフの描き直しが重くならないか、プレビューで確かめる。重ければ、表示だけ間引く(判定は生の値)など、表示の側で直す(決めたことを実装メモに)。
- `docs/arch/judge.md`・`docs/arch/stages.md`・`docs/arch/ui-graph.md`・音の節を書き換える。

## テスト
- `envelopeBins`: 正弦波 ±1 V・1000 Hz・0.01 s・刻み 1e-6 を 200 区間に → どの区間も hi ≈ 1・lo ≈ −1(区間 50 µs は周期 1 ms より短いので、区間によって ±1 に届かない。その形をそのまま確かめる。たとえば 10 周期を 10 区間なら全区間 ±1)。
- 判定: 目標と同じ波で誤差 0。振れ幅が 0.8 倍の波で誤差 0.1 前後(式どおりに計算した値と比べる)。fromS より前の違いは効かない。
- `validateStage`: dtS 1e-6・durationS 0.03 は通る。durationS 0.04(4 万ステップ)は拒む。`envelope` の tolerance が数でないと拒む。
- 仮の面(テストの中だけ。T218 の AM の信号源): アンテナ(A 局 ±6 V・5 kHz・声 100 Hz)→ 4.7 kΩ → 2.2 mH の固定、想定解 0.47 µF、判定 envelope・tolerance 0.05・fromS 0.01、dtS 1e-6・0.03 s で:
  - 想定解は誤差 0。0.33 µF は 0.29 前後、0.68 µF は 0.32 前後で不合格(試作 0.292・0.317)。
- 音: fromS がある面の目標の音の長さの元が fromS 以降になる(`toSoundSamples` に渡す時刻の範囲)。
- 今の全面の判定・目標の数字が変わらない。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] プレビュー: テスト用の仮の面を一時的に一覧へ足して(コミットしない)開き、目標が帯で、0.33 µF と 0.47 µF の出力の違いが帯との重なりで分かる(スクショ 2 枚)。置く・消すたびの試しの線と再生が引っかからない(体感で 0.2 秒以内)。

## 対象外
- AM の信号源(T218)、面(T220〜T222)
- スペクトルの表示をパズルの面に出すこと

## 実装メモ
- 判定は `judge.ts` の `envelopeError`・`envelopeStartBin`・`ENVELOPE_BINS`、包絡線は `judge/envelope.ts` の `envelopeBins`。仮の面の実測: 0.47 µF 誤差 0・0.33 µF 0.297・0.68 µF 0.322・コイルだけ 0.343(試作より 0.005 大きいが範囲内)。全面の目標・想定解の判定は変更前と完全に同じ(全面を出力して比べた)。
- 1000 Hz・0.01 s の正弦波は 200 区間(50 µs)が周期より短いので、振れ幅 0.8 倍の誤差は 0.1 ではなく 0.1/√2 ≈ 0.071(式どおり。テストは式の値と、区間に周期が入る 20 kHz で 0.1 前後を確かめた)。
- グラフの出力・試しは判定と同じ 200 列の縦の線の束(演出の `paths` も束)。重さはプレビューで置く・戻す 35〜50 ms・再生 1 フレーム 1 ms 未満で、間引きは不要だった。手がかり(`diagnose`)の文は envelope にはまだない(close だけ)。一覧の小さな図(thumb)は 200 点の目標のままなので、キャリアの面では塗りつぶしに見える。
- 音: `ampSoundWave`・`soundWindow` で fromS 以降だけをくり返す。最初のバナーの秒数は durationS − fromS から出すようにした(面 85 は「0.02 秒」に変わる)。
- 後続(T220〜): 仮の面は `stages/carrierTestStage.ts`(一覧に入れない)。面の JSON は `"dtS": 0.000001`・`"judge": { "type": "envelope", "tolerance": 0.05, "fromS": 0.01 }`。ステップ数は 30000 以下。
