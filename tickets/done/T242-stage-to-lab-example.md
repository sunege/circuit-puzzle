# T242: 面の想定解を実験室の回路に写す(回路例の土台)

## 目的
ユーザーの決定(2026-12-05)。クリアした面の想定回路が、実験室の「回路例」に並び、開いて値をいじって遊べるようにする。このチケットは、面 → 実験室の回路(`LabFile`)に写す純粋な関数と、実験室が面と同じ刻み・観測時間で解けるようにするところまで。選ぶ画面は T243・T244。

## 読むもの
- `docs/spec.md` の「実験室の回路例(フェーズ 3.47)」の「写し方」
- `docs/arch/stages.md` の 6 節(StageDef・`stageMarkers`・固定部品・実験室 `stages/lab.ts`・刻み)
- `docs/arch/ui-lab-learn.md` 8.14(実験室)のうち、設定のシートと信号源の設定と見本の回路
- `src/stages/lab.ts`(`LabSettings`・`LAB_DURATIONS`・`LAB_SIZES`・`labStageFor`・`labDtFor`)・`src/stages/evaluate.ts`(実験室の刻みの決め方)
- `src/game/labFile.ts`(`LabFile`・`toLabFile`・`parseLabFile`・`importLabFile`)・`src/stages/labSamples.ts`(見本の回路の形)
- `src/stages/fixtures.ts`・`src/stages/blackBox.ts`(`blackBoxParts`・`blackBoxWires`)・`src/stages/types.ts`(`switchEvents`・`isTimingLocked`)
- 部品の時刻(timing)の形: `docs/arch/board.md` の timing と `timingProblem`
- 実験室の設定のシート `src/ui/screens/labSettingsSheet.ts` と信号源の設定 `src/ui/screens/labMode.ts`(`LAB_HZS` などの一覧を使う所)

## 作るもの

### 写す関数(純粋。例 `src/stages/labExample.ts`)
- `stageExampleFile(stage: StageDef): LabFile`。名前は `面 ${画面の面番号} ${circuitName}`(画面の番号は `worlds.ts` の表示の番号)。
- 盤面:
  - 想定解(`reference`)に固定部品・固定の配線を足した盤(`withStageFixtures` などの今の関数を使う)から、固定の印(`fixed`)をすべて外す。配線もふつうの配線にする。
  - 箱の面(`blackBox`、44〜47)は、箱の中身(`blackBoxParts`・`blackBoxWires`)を、見えるふつうの部品と配線として足す。
  - `switchEvents` のある面は、各スイッチ・切替スイッチの部品の timing にその時刻を写す(実験室で同じ時刻に動く)。
  - 測定点: 面の `markers`(OUT・OUT1・OUT2 など)を実験室の OUT1〜3 の位置(`markerMoves`)に写し、使わない測定点は `markerOff`。OUT だけの面は OUT1。
- 盤の大きさ: 面の盤が入る一番小さな `LAB_SIZES`。GND の行(`ground.y` = rows − 1)が実験室の最下段にそろうよう、部品・配線・測定点をすべて縦に (実験室の rows − 面の rows) だけずらす。
- 設定: `durationS` = 面の `durationS`、`dtS` = 面の `dtS ?? 1e-3`(下の新しい項目)、雑音なし。

### 実験室の刻み
- `LabSettings` に省ける `dtS?: number` を足す。`parseLabSettings`・ファイル・URL の受け渡しで読み書きする(古いファイルは dtS なしで今まで通り)。
- `evaluateBoard` は実験室の面で `dtS` があればそれで解き、なければ今の `labDtFor`。ステップ数の上限は今の `LAB_MAX_STEPS` のまま(面は 3 万以下なので収まる)。
- `durationS` は `LAB_DURATIONS` にない値(0.006・0.024・0.6・1.5 など)も受け付ける(正の有限の数で、ステップ数が上限以内)。
- 設定のシートで観測時間を選び直すと `dtS` は外す(今の決め方に戻る)。今の観測時間が一覧にないときは、その値も選べる項目として出す(選ばれた状態)。
- 信号源の設定で、今の値が一覧(`LAB_HZS`・`LAB_AMPLITUDES` など)にないとき(440 Hz・±9 V など)も、その値を選ばれた項目として出す。一覧から選び直せば一覧の値になる。

### 全面のテスト
- 全 101 面(`allStages()`)で `stageExampleFile` を作り、`parseLabFile(stringifyLabFile(file))` を通ったうえで、実験室の面(`labStageFor(file.settings)`)で `evaluateBoard` したときの各測定点の波形が、面の想定解を面で解いた OUT の波形と同じになること(各点の差 ≤ 目標の振れ幅の 1e-3。電流の面は電流計の値で)。
- 合わない面があったら、数値や面を変えずに、面の id と原因を実装メモに書いて止め、ユーザーに確認する。

### 文書
- `docs/arch/stages.md` 6 節の実験室に `LabSettings.dtS` と `stageExampleFile` を書き足す。`docs/arch/ui-lab-learn.md` 8.14 に、一覧にない値の出し方を一言。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] 全 101 面の写した回路が、面と同じ波形になるテストが通る
- [ ] 箱の面・スイッチの時刻がある面・盤が 21×15 より大きい面(68・71・90)・AM ラジオ(刻み 2e-7)・シンセ(刻み 1e-5)を個別に確かめるテストがある
- [ ] `dtS` のある `LabFile` の書き出し・読み込み、古いファイル(dtS なし)の読み込みのテストがある
- [ ] プレビューで確かめる: ブラウザのコンソールで写した回路のファイルを実験室に読み込み(`importLabFile` を使う。画面の入口は T243)、面 30(id 30)と面 99(id 102)が実験室で面と同じ波形を出し、設定のシートに観測時間 0.6 s が選ばれた状態で出る

## 対象外
- 回路例を選ぶ画面・開いたあとの札(T243)、探す・お気に入り(T244)
- 自分のクリアした盤面を写すこと
- 面のデータ・想定解の数字を変えること

## 実装メモ
- 全 101 面は写し方のバグなしで面と同じ波形(面のデータ・数値は変えていない)。stage データ側の変更はなし。
- 仕様外の足しもの: `StageDef.labDtFixed`(dtS 付きの設定の実験室の面。`labStageDt`)、実験室の検証を dtS ≥ 2e-7・100000 ステップまで緩めた、`allowedValues.inductor` に AM ラジオの 88 µH(`LAB_INDUCTOR_VALUES`。固定のコイルは候補外のため)。
- スイッチの時刻 0.05 s・0.15 s(面 id 78・79・99〜104)は timing の検証が 0.1 s の倍数だったので、`TIMING_VALID_STEP_S` = 0.05 の倍数まで受けるようにした(UI の刻みは `TIMING_STEP_S` = 0.1 のまま。0.05 s の切り替えを UI で動かすと 0.1 s 刻みに丸まる)。
- 電流だけの面(id 3・16・17・21・32)は OUT1 を残す(測定点は 1 つ以上必要)。面の測定点のうち probes に出ないもの(id 69〜71 の S̄・R̄ など)は写さない。箱の中身の id は `box-` を `bx` に替える(`box-` は盤で特別扱いのため)。
