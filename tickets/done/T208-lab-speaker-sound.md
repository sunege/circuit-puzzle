# T208: 実験室の 🔊 はスピーカーの音を鳴らす

## 目的
ユーザーの要望(2026-12-04、第 9 回の改善の 6)。スピーカーの素子ができたので、実験室で音を聞く 🔊 は、スピーカーの両端の電圧を鳴らす。スピーカーを置いていなければ 🔊 は出さない。今の「測定点 1 を音で聞く」(T99)はなくす(ユーザーが了承)。

## 読むもの
- `src/ui/screens/labSoundButton.ts`(今の 🔊)、`src/ui/screens/labHeadButtons.ts`(出し入れ)
- `src/ui/screens/ampSoundButtons.ts` の `ampSoundSamples`(音の面でスピーカーの電圧を音にする)
- `src/ui/soundBuffer.ts` の `toSoundSamples`
- `src/ui/tester.ts` の `testerReading`(格子点から節点の電圧を引く方法)
- `docs/arch/ui-lab-learn.md` の T99 の段落

## 作るもの
- 純粋な関数 `speakerSeries(board, evaluation): { times; values } | null` を `src/ui/speakerSound.ts` に作る。
  - 盤の最初のスピーカー(`type === 'speaker'`)の 2 つの端子の電圧の差を、時刻ごとに返す。
  - スピーカーがない・測定がない・端子が節点に載っていないときは null。
  - 端子の点から節点を引く方法は `testerReading` と同じにする。
- 🔊 は、盤にスピーカーがあり、測定がある(`ev.sim` がある)ときだけ出す。
  - `sync()` で盤とその時の測定を見る。盤が変わってスピーカーがなくなったら隠して止める。
- 音の大きさは今の 🔊 と同じ決め方(`toSoundSamples` の既定。大きさをそろえる)。
- 文言:
  - `aria-label`・`title` を「スピーカーの音を聞く」にする。
  - 最初の 1 回のトーストは「スピーカーの電圧を音にします。観測時間を短くして、100 Hz〜5 kHz の波で試してください」。
- テスト `src/ui/speakerSound.test.ts`:
  - スピーカーを置いた簡単な回路(信号源とスピーカー)の評価で、`speakerSeries` が信号源の波と同じ大きさになる。
  - スピーカーなしは null。
- `docs/arch/ui-lab-learn.md` の T99 の段落を直す。

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビューで、実験室に信号源とスピーカーを置いて測ると 🔊 が出て、音が鳴る。スピーカーを消すと 🔊 が消える。

## 対象外
- 音の面(`sound: true`)の「🔊 目標」「🔊 出力」。スピーカーが 2 つ以上あるときに選ぶこと(1 つ目だけ)

## 実装メモ
- `speakerSeries`(`src/ui/speakerSound.ts`)は最後の測定の盤(`Measurement.board`)で見る。測り直してスピーカーがなくなると 🔊 は隠れて止まる(盤を変えただけでは次の測定まで出たまま)。
- 🔊 の音は `toSoundSamples` の既定(大きさをそろえる)。`labSoundButton.ts` から `readProbe` の読みをなくした。
- スピーカーは 2 つ以上でも 1 つ目だけ。T99 の段落(`docs/arch/ui-lab-learn.md`)を書き換えた。
