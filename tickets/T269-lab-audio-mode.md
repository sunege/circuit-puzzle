# T269: 実験室の音響モード(刻み・🔊・音量)

実験室で音の面の回路例(シンセ・エフェクター)を開いても、観測時間や盤の大きさを変えると次のことが起きる(2026-12-09 の要望)。

- 回路例の札(`LabSave.example`)が外れて、盤にスピーカーがなければ 🔊 が消える。
- 面の刻み(`LabSettings.dtS`)が外れて、`labDtFor` の粗い刻みに戻る。たとえば信号源のないシンセは、観測時間 2 s で 200 µs 刻みになり、音が濁る。

そこで実験室の設定に **「モード: 通常 / 音響」** を足す。モードは設定に残すので、観測時間などを変えても外れない。音響モードでは、グラフの見出しの「▶ 出力」を **「▶ 発音」** にし、押すと測定してすぐ鳴らす(2026-12-09 の追加の要望)。このチケットで作るのは、モード・刻み・発音ボタン・音量の基準まで。グラフの塗りつぶしと再生位置の線は T270、発音時間と余韻は T271 で作る。

## 読むもの

- `docs/spec.md` の UI/UX の「実験室の音響モード(フェーズ 3.55)」
- `docs/arch/stages.md` の「実験室(`stages/lab.ts`)」
- `docs/arch/ui-lab-learn.md` の 8.14 の「設定・盤の大きさ・回路のシート」「回路例」「音」
- `src/stages/lab.ts`(`LabSettings`・`parseLabSettings`・`labStageFor`・`labDtFor`・`labStageDt`・`labCoarseNote`)
- `src/stages/labExample.ts` の `stageExampleFile`
- `src/stages/types.ts` の `labDtFixed`、`src/stages/validate.ts` の `labDtFixed` の検査
- `src/game/progress.ts` の `saveLabSettings`
- `src/ui/screens/labSettingsSheet.ts`・`labMode.ts` の `choiceRow`
- `src/ui/screens/labSoundButton.ts`・`src/ui/speakerSound.ts`・`src/ui/soundBuffer.ts`
- `src/ui/screens/labHeadButtons.ts`、`src/ui/screens/measureController.ts`(`runButton` の文字・`start`・`syncButton`。いま 375 行)・`measureTypes.ts`
- `src/ui/screens/play.ts` の `runButton`・`outSound`・ショートカット(いま 382 行なので、足す配線はほかのファイルに置く)、`src/ui/screens/measureViewKey.ts` の `labCoarseNote` の呼び出し

## 作るもの

### 1. 設定の形(`stages/lab.ts`)

- `LabSettings` に 2 つ足す。
  - `mode?: 'audio'`。省くと通常。
  - `soundScaleV?: number`。音量の基準。この電圧を最大の音量にする。省くと「自動」(いまと同じく、最大の振れでそろえる)。
- `parseLabSettings` は次を受ける。
  - `mode` は省略か `'audio'`。
  - `soundScaleV` は正の有限の数で、`mode: 'audio'` のときだけ持てる。
  - `mode: 'audio'` で `durationS` が `LAB_AUDIO_MAX_S` を超えるものは受けない(undefined)。
  - 違う形は undefined にする(いまの決まりと同じ)。
- 定数を足す。
  - `LAB_AUDIO_DT_S = 4e-5`(毎秒 2.5 万点)
  - `LAB_AUDIO_MAX_S = 4`(`LAB_AUDIO_DT_S` で `LAB_MAX_STEPS` = 10 万ステップに収まる長さ)
  - `LAB_AUDIO_DURATIONS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 4]`
  - `LAB_SOUND_SCALES = [0.5, 1, 2.5, 5, 9]`
  - `LAB_DEFAULT_SOUND_SCALE_V = 2.5`(音の面の `soundScaleV` の既定と同じ)
- `labStageFor(settings)` は、`mode: 'audio'` のとき面に `labAudio: true` を付ける。
  - `StageDef` に `labAudio?: true` を足す。検査は `labDtFixed` と同じく「省略か true・実験室の面だけ」。
- `labStageDt` の決め方:
  - `labDtFixed` の面は、いまのまま `dtS`。
  - `labAudio` の面は `labAudioDt(durationS, board)` = `max(durationS / LAB_MAX_STEPS, min(LAB_AUDIO_DT_S, labDtFor(durationS, board)))`。信号源が速ければ、いまより細かくなるのはそのまま。
  - ほかは、いまのまま `labDtFor`。
- `labCoarseNote` は、実際に解く刻み(`labStageDt`)で調べる。`measureViewKey.ts` の呼び出しを合わせる。

### 2. 回路例は音響モードで開く(`stageExampleFile`)

音の面(`stage.sound === true`)の回路例の設定に、`mode: 'audio'` と `soundScaleV: stage.soundScaleV ?? LAB_DEFAULT_SOUND_SCALE_V` を入れる。
- `dtS` は今までどおり面の刻みを持つ。観測時間を変えるまでは、面と同じ刻みで解く。
- 音の面でない回路例と見本は、今のまま通常にする。

### 3. 設定のシート(`labSettingsSheet.ts`)

いちばん上に `choiceRow('モード', [通常, 音響])` を足す。その下に小さな説明(`.lab-note`)を置く: 「音響: 音に使える細かさで計算し、「▶ 発音」で測定してすぐ鳴らします(観測時間は 4 秒まで)」。

- **通常 → 音響**:
  - `mode: 'audio'` にする。`soundScaleV` は付けない(自動)。
  - `durationS` が 4 s を超えていたら 4 s にし、`dtS` を外す。
  - `applyLabSettings` で入り直す。
- **音響 → 通常**:
  - `mode` と `soundScaleV` を外す。`durationS` と `dtS` はそのまま。
- **観測時間の行**:
  - 音響モードでは、`LAB_AUDIO_DURATIONS` に `withCurrentValue` を通したものを出す。
  - 選び直したときに `dtS` を外すのは、今と同じ。
- **音量の基準の行**: 音響モードだけ、観測時間の下に出す。
  - 選べる値は「自動」と、`LAB_SOUND_SCALES` に `withCurrentValue` を通した値(表示は `±2.5 V` の形)。
  - 自動は `soundScaleV` を外す。
  - 変えても入り直さなくてよい。設定を保存するだけでよい。ただし入り直すほうが簡単なら、それでもよい。
- **モードと音量の基準だけを変えたとき**: 回路例の札(`example`)は外さない。`saveLabSettings` の「同じ」の判定は、今のまま観測時間と盤の大きさだけを見る。

### 4. 「▶ 発音」ボタン(音響モードの「出力」)

- **文字**: 音響モード(`stage.labAudio`)では、グラフの見出しの「▶ 出力」を「▶ 発音」にする。title・aria-label も「発音」にする(「発音(回路が変わりました)」など、今の「出力」の言い方に合わせる)。ショートカットのキーは同じ。
  - `MeasureControllerOptions` に `runLabel?: string`(省くと「出力」)を足す。
  - 鳴っている間の「■ 止める」に変えるため、measureController の返す形に、ボタンの文字を一時的に変える関数(たとえば `setRunText(text | null)`。null で元に戻す。変更の印 `.run-dot` は残す)を足す。
- **押したとき**:
  1. 今の「出力」と同じく測定する。ただし、左から描く演出(1 回目の掃引)はしない。すぐにグラフを描き、再生の行は最後の時刻で出す(`start(false)` と同じ流れ)。演出は約 2 秒かかり、盤も止まるので、音と合わないため。
  2. 続けて、測定した結果を鳴らす。鳴らす電圧はスピーカー、なければ OUT1(`labSoundSeries(board, evaluation, true)`)。
  - どちらもなければ鳴らさない。トースト「鳴らす電圧がありません。スピーカーか OUT1 をつないでください」を出す。
- **鳴っている間**: ボタンを「■ 止める」にする。押すと音を止める(測定し直さない)。音が終わったら「▶ 発音」に戻す。
  - 押したときの分け方は、`runButton` に capture の listener を足して、鳴っている間だけ止めて `stopImmediatePropagation` する(play.ts の 234 行と同じやり方)。ショートカットは `runButton.click()` なので、同じ動きになる。
  - 盤を変えて測定が古くなったら、音を止める。面を離れるときも止める。
  - 鳴っている間も盤は止めない(`lock` しない)。
- **🔊**: 音響モードでは、見出しの 🔊 を出さない(「▶ 発音」が代わる)。
  - 通常モードの 🔊 は今のまま(盤にスピーカーがあるとき、または `labExampleIsSound` の札があるとき)。
- **鳴らし方**:
  - 音響モードで観測時間が 0.1 s 以上なら、くり返さず 1 回だけ鳴らす(`toSoundSamples` の `minSeconds` を 0 にする)。
  - 0.1 s 未満なら、今と同じく約 1 秒になるまでくり返す。
- **音量**: 音響モードで `soundScaleV` があれば、`toSoundSamples` の `fullScaleV` に渡す(決まった倍率で、±0.8 で切る)。なければ今と同じく、最大の振れでそろえる。
- **最初の説明**: 音響モードで初めて鳴らしたとき(実験室を開いている間に 1 回)、トーストを出す。
  - 「音響モード: スピーカー(なければ OUT1)の電圧を音にします。観測時間が 0.1 秒以上なら 1 回だけ鳴らします」
  - 通常モードの 🔊 の文は今のまま。
- **関数**: 鳴らし方の決め方は、純粋な関数(たとえば `labSoundPlan(stage, settings): { minSeconds; fullScaleV? }`)にしてテストする。
- **分け方**:
  - 音を鳴らす部分(AudioContext を作る・サンプルを鳴らす・止める・終わりを知らせる)は 🔊 と同じなので、`labSoundButton.ts` から `labSoundPlayer.ts` に分けて、🔊 と発音の両方で使う。
  - player には `position(): number | null` を持たせる。鳴らし始めてからの秒数で、鳴っていなければ null を返す。`AudioContext.outputLatency`(なければ `baseLatency`、それもなければ 0)を引き、0 未満は 0 にする。T270 の再生位置の線が使う。
  - 発音の配線は新しいファイル(たとえば `labVoice.ts`)に置き、play.ts に足すのは数行にする。

### 5. 文書

- `docs/arch/stages.md` の「実験室」: 設定・刻みの行に、`mode`・`soundScaleV`・`labAudio`・`labAudioDt`・定数を書き足す。
- `docs/arch/ui-lab-learn.md` の 8.14: 次を書き足す。
  - 「設定」: モードと音量の基準の行
  - 「回路例」: 音の面は音響モードで開く
  - 「音」: 音響モードの「▶ 発音」と 🔊 の出し分け、`labSoundPlayer`

## テスト

- `parseLabSettings`:
  - `mode: 'audio'` と `soundScaleV` を読む。
  - 次の 3 つは undefined: `mode` が別の値、`soundScaleV` だけある、音響で 5 s。
- `labStageDt`(`labAudio` の面):
  - 信号源のない盤で、0.6 s と 2 s はどちらも 4e-5。
  - 4 s は 4e-5(ステップ数 ≤ `LAB_MAX_STEPS`)。
  - 信号源 1 MHz の盤では、`labDtFor` と同じ細かさのまま。
- `stageExampleFile`:
  - id 101(画面の面 98)の設定は `mode: 'audio'`・`soundScaleV: 5`・`dtS: 2e-5`。
  - id 84(画面の面 81)の設定は `mode: 'audio'`・`soundScaleV: 2.5`。
  - 音の面でない id 36(画面の面 33)は `mode` なし。
- **音響モードの刻みで解いても、想定解が合格する**(管理者が試作で確かめた数値):
  - 方法: id 99〜111 の想定解を、面の `dtS` を 4e-5 にして解き、元の刻みの包絡線と比べる(`envelopeError`)。
  - 結果: 誤差の最大は 0.0124(id 103)で、どの面も許容幅(0.012〜0.05)を下回る。
  - テストにするなら、1〜2 面で十分。
- `labSoundPlan`:
  - 音響・0.6 s・5 V → `{ minSeconds: 0, fullScaleV: 5 }`
  - 音響・0.03 s → `minSeconds: 1`
  - 通常 → 今と同じ(`minSeconds: 1`、`fullScaleV` なし)
- `saveLabSettings`: モードだけを変えても、`example` は残る。

## 受け入れ基準

- `npm run check` が通る。
- プレビューで確かめる。
  - 実験室 → 回路例 → 画面の面 98(id 101)「音の形を決める(ADSR)」を開く。設定のモードが「音響」。
  - グラフの見出しのボタンが「▶ 発音」。押すと、演出なしでグラフがすぐ出て、音が 1 回鳴る。鳴っている間は「■ 止める」で、押すと止まる。🔊 は出ない。
  - 観測時間を 1 s に変える。設定はモード「音響」のまま、ボタンも「▶ 発音」のまま。押すと 1 秒の音が 1 回鳴り、終わると「▶ 発音」に戻る。
  - 鳴っている間に盤の部品を動かすと、音が止まる。
  - 音響を通常に戻す。ボタンは「▶ 出力」で、左から描く演出も今までどおり。🔊 は出ない(盤にスピーカーがないため)。
  - 音はプレビューでは聞こえないので、ボタンの文字が「■ 止める」→「▶ 発音」と変わる時間で確かめる。

## 対象外

- グラフの塗りつぶし(T270)。発音時間・余韻(T271)。
- 問題を作る画面(`customStageFromLab`)の扱いは変えない。音響モードの回路から問題を作っても、普通の面になる。
- パズルの音の面の「🔊 目標」「🔊 出力」と「▶ 出力」は変えない。
- 再生位置の線(T270)。

## 実装メモ
- `labVoice.ts` は runButton の capture で常に `stopImmediatePropagation` し、測定は `measure.start(false)` を自分で呼ぶ。`createLabVoice().position()` が T270 の再生位置の線の入り口。
- `labSoundPlayer.ts` に `labSoundPlan`・`createLabSoundPlayer`。🔊 は `createSoundButton(..., hidden)` で音響モードのとき隠す。`measureController` に `runLabel`・`setRunText` を追加。
- 設定のシートは、モード・音量の基準の変更も `applyLabSettings` で入り直す(簡単なほうを採用)。テストは `src/stages/labAudio.test.ts`。
