# T91: 実験室の設定(観測時間・盤の大きさ)のモデル

## 目的
授業で実験室を簡易シミュレータとして使えるように、観測時間と盤の大きさを実験室ごとに変えられる下地を作る。このチケットは**純粋なロジックと保存だけ**で、選ぶ画面は T92・T93 で作る。

## 読むもの
- `docs/architecture.md` の 3.1・3.2(時間刻み)・6(`StageDef`・`ALLOWED_DT_S`)・7(`LabSave`)・8.14(実験室)・10「第 6 回の拡張」の「授業で使える実験室」
- `src/stages/lab.ts`、`src/stages/index.ts`(`getStage`)、`src/stages/types.ts`、`src/stages/validate.ts`(dtS の検証)、`src/stages/target.ts`(WeakMap)、`src/game/progress.ts`(`LabSave`・`saveLabBoard`)、`src/game/save.ts`(`parseLab`)、`src/ui/state.ts`(`gotoStage`・`saveBoardNow`)

## 作るもの
- **設定の型と候補**(`src/stages/lab.ts`)
  - `interface LabSettings { durationS: number; cols: number; rows: number }`
  - `LAB_DURATIONS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20]`、`LAB_SIZES = [{ cols: 15, rows: 13 }, { cols: 21, rows: 15 }, { cols: 27, rows: 19 }]`、`DEFAULT_LAB_SETTINGS = { durationS: 2, cols: 15, rows: 13 }`
  - `labDtOf(durationS) = durationS / 10000`(1 万ステップ)
  - `labStageFor(settings): StageDef`: 今の `LAB_STAGE` の中身を、`durationS`・`dtS = labDtOf(durationS)`・`board`・`ground.y = rows − 1`・OUT1〜3 の位置 (cols − 3, rows − 10)・(cols − 3, rows − 5)・(cols − 3, rows − 3) にしたもの(15×13 で今の (12,3)・(12,8)・(12,10) になる)。`labInitialBoard(settings?)` も電池・信号源の位置を下端からの距離で決める(15×13 で今と同じ)。
  - `LAB_STAGE` は `labStageFor(DEFAULT_LAB_SETTINGS)` として残す(テスト・既存の呼び出し用)。
  - `parseLabSettings(raw): LabSettings | undefined`(候補にない値・形が違うものは undefined)。
- **dtS の検証**: `validateStage` は `lab` の面(と、T108 で足す `custom` の面)では `ALLOWED_DT_S` を見ず、「1e-6 以上、かつ round(durationS / dtS) ≤ 20000」を確かめる。ふつうの面は今のまま。
- **動的な面**(`src/stages/dynamic.ts`): `setDynamicStage(stage: StageDef)`・`clearDynamicStage(id)`。`getStage(id)` は登録があればそれを返す(なければ今まで。実験室の既定は `LAB_STAGE`)。純粋なモジュール(DOM に触れない)。
- **保存**: `LabSave.settings?: LabSettings`。`parseLab` が読み、`saveLabSettings(save, settings)`(progress.ts)を足す。version は 4 のまま。
- **つなぐ**: `gotoStage` で実験室に入るとき、`save.lab.settings ?? DEFAULT_LAB_SETTINGS` から `labStageFor` を作って `setDynamicStage` する。盤面がその大きさに入らない保存(古い保存は 15×13 なので入る)は、今の盤面の扱いと同じく `migrateLabBoard` のあとに範囲外の物を捨てる。
- architecture.md の 6・7・8.14 を書き換え、10「第 6 回の拡張」の T91 を「実装済み」にする。

## テスト
- `labStageFor(DEFAULT_LAB_SETTINGS)` が今の `LAB_STAGE` と同じ盤・マーカー・GND(`toEqual` で比べてよい。dtS は 2e-4 で今と同じ)。
- `labStageFor({ durationS: 0.01, cols: 27, rows: 19 })`: dtS 1e-6、GND y = 18、OUT1 (24, 9)、`validateStage` を通る。
- 0.01 s・1e-6 で、方形波 1 kHz → 1 kΩ → 100 nF の盤面を `evaluateBoard` して警告なし(値 100 nF は T92 まで候補にないので、このテストは盤の検証を通さずネットリストを直接 simulate してよい)。
- ふつうの面で dtS 3e-4 は今までどおり検証エラー。
- `parseLabSettings` が候補外(durationS 3、cols 16)を捨てる。保存の往復で settings が残る。
- `setDynamicStage` した面が `getStage` で返る。

## 受け入れ基準
- [ ] 既存の実験室の盤面とテストがそのまま通る(既定の設定で今と同じ)
- [ ] 上のテストが通る
- [ ] `npm run check` が成功する

## 対象外
- 観測時間・盤の大きさを選ぶ画面(T92・T93)
- 信号源の周波数・コンデンサの値の候補を広げること(T92)

## 実装メモ
- `labStageFor`・`labInitialBoard(settings?)`・`parseLabSettings`・`fitLabBoard`(盤に入らない部品・線を捨てる)は `src/stages/lab.ts`、`setDynamicStage` 系は `src/stages/dynamic.ts`。テストは `labSettings.test.ts`。
- `validateStage` の dtS 範囲検証は `stage.lab` の面だけ(T108 で `custom` を足すときは同じ分岐に加える)。
- `saveLabBoard` は `lab.settings` を残すように変えた(従来は `{ board }` に置き換えていた)。`saveLabSettings` は盤面を残す。
- `gotoStage` が実験室の面を `setDynamicStage` で登録する。設定を変えて入り直すと盤面は `fitLabBoard` で盤の大きさに収める。
