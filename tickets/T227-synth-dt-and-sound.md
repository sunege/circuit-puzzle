# T227: 刻み 1e-5・2e-5 と、シンセの面の音(発振の音のつなぎ目・音の大きさ)

## 目的
ワールド 12・13「シンセサイザー」の準備。音の高さの発振器とフィルタを正しく計算できる刻みを足し、自分で発振する面と ±9 V の面の音を、割れずにつなぎ目なく鳴らせるようにする。仕様は `docs/spec.md` の「シンセサイザーの面(フェーズ 3.39〜)」の「刻み」「自分で発振する面の音」「音の大きさ」。

## 読むもの
- `docs/spec.md` の「シンセサイザーの面(フェーズ 3.39〜)」の箇条書き(表は読まなくてよい)
- `docs/arch/stages.md` の `StageDef`(`dtS`・`sound`)
- `docs/arch/ui-lab-learn.md` の「音の面」(`createAmpSoundButtons`・`ampSoundWave`・`soundWindow`)
- `src/stages/types.ts`(`ALLOWED_DT_S`・`MAX_STAGE_STEPS`)・`src/stages/validateCheck.ts`
- `src/ui/screens/ampSoundButtons.ts`・`src/ui/soundBuffer.ts`・`src/ui/ampSound.test.ts`
- `src/judge/judge.ts` の `measureOscillation`(中間の高さの決め方)

## 作るもの
- **刻み**: `ALLOWED_DT_S` に `2e-5` と `1e-5` を足す(並びは大きい順: 1e-3・5e-4・2e-4・1e-4・2e-5・1e-5・1e-6・2e-7)。`validateCheck.ts` の文言も直す。ステップ数の上限(30000)は変えない(1e-5 なら 0.3 s、2e-5 なら 0.6 s まで)。
  - 刻みで分けている所がほかにないか確かめる(`grep -rn "dtS" src | grep -v test`)。キャリアの面の扱い(`dtS <= 1e-6` で 0.2 ms の移動平均)は 1e-5・2e-5 では動かないこと。
- **発振の面の音のつなぎ目**: `ampSoundWave(stage, kind, measurement)` で、判定が `oscillation` の面は、`soundWindow` で fromS 以降にしたあと、さらに整数個の周期に切る。
  - 切り方: その波の最大と最小の中間を下から上へ横切るステップ(`measureOscillation` と同じ向き)のうち、最初のステップから最後のステップの 1 つ前までを残す。横切りが 2 回未満なら切らない。
  - 純粋な関数(例 `wholePeriods(wave): { times; values }`)にして、`ui/soundWindow.ts` か今 `soundWindow` がある所に置く。目標と出力の両方に使う。最初のバナーの「N 秒の波をくり返して 1 秒」の N は今のまま(durationS − fromS)でよい。
- **音の大きさ**: `StageDef.soundScaleV?: number`(音の面だけ。この電圧を最大 0.8 にする。省略は今の `AMP_FULL_SCALE_V` = 2.5)。`createAmpSoundButtons` が `toSoundSamples` に渡す倍率をこの値にする。`validateStage` は正の有限の数だけ通し、`sound` のない面に付いていたら拒む。今ある面には付けない(音は変わらない)。
- `docs/arch/stages.md`(`ALLOWED_DT_S`・`soundScaleV`)、`docs/arch/ui-lab-learn.md`(発振の面の音)を書き換える。

## テスト
- `validateStage`: dtS 1e-5・durationS 0.3 は通り、0.31 は拒む。dtS 2e-5・0.6 は通る。dtS 3e-5 は拒む。`soundScaleV` 0・−1・NaN と、`sound` なしの面の `soundScaleV` を拒む。
- `wholePeriods`: 振れ幅 1・400 Hz の正弦波を刻み 1e-5 で 0.02 s(2001 点)並べたもの → 残る長さが 400 Hz の周期(2.5 ms)の整数倍に 1 ステップ以内で一致し、最初の値が中間(0)のすぐ上(0〜0.03)。横切り 1 回だけの波(0 → 1 の坂)はそのまま返す。
- `ampSoundWave`: oscillation の面では目標・出力の長さが整数個の周期になる(T228 の前なので、仮の oscillation の面を作るか、面 30 の想定解に `sound: true` を付けた複製で確かめる)。waveform・envelope の面は今と同じ長さ。
- 音の大きさ: `soundScaleV: 9` の面で ±9 V の方形波の目標を `toSoundSamples` に通すと、最大の絶対値が 0.8(±0.01)で切れない。省略した面は今と同じ。
- 全面と単元の面の想定解・通しのテストの数字が変わらない。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] 上のテストが通る

## 対象外
- ワールド 12 の面(T228・T229)、掛け算器(T230・T231)
- 実験室の刻み(`labDtFor`)は変えない

## 実装メモ
- `wholePeriods` は `src/ui/wholePeriods.ts`(テストは同名 `.test.ts`)。`ampSoundWave` の内部 `windowed` が oscillation の面だけ `soundWindow` のあとに通す。
- 刻みで分けている所は `needsCarrierSmoothing`(`dtS <= 1e-6`)だけで、1e-5・2e-5 では動かない(変更なし)。
- `soundScaleV` は `validateCheck.ts` で検証(正の有限・sound 必須)。数値は `num()` が NaN を先に拒む。既存の面には付けていない。
- 仕様からの逸脱なし。`npm run check` 198 ファイル・2023 テスト通過。
