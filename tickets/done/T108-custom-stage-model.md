# T108: 自作の問題のモデル(実験室の回路から面を作る)

## 目的
先生や友だちが実験室で組んだ回路を、そのまま「この波形を作れ」という問題にできるようにする。このチケットは純粋なロジック・ファイルの形・保存だけで、画面は T109・T110。

## 読むもの
- `docs/architecture.md` の 6(`StageDef`・固定の配線・置き場所の印)・7・8.14・10「第 4 回の改善」の「固定の配線と置き場所の印」・10「第 6 回の拡張」の「自作の問題」「動的な面」
- `tickets/done/T91`・`T95`・`T96` の実装メモ
- `src/stages/types.ts`(`typeLimitOf`・`constraintsOf`)、`src/stages/validate.ts`、`src/stages/lab.ts`(`labStageFor`)、`src/stages/evaluate.ts`、`src/stages/target.ts`、`src/stages/dynamic.ts`、`src/game/labFile.ts`(検証の書き方)、`src/game/progress.ts`(`placeableItemCount`・`fitBoardToInventory`)、`src/ui/trayModel.ts`・`src/ui/swapModel.ts`(実験室の「手持ちを使わない」分岐。`stage.lab` を見ている所)

## 作るもの
- **面の印**: `StageDef.custom?: true`。`validateStage` は custom でも実験室と同じ dtS の規則(T91)。手持ちを使わない分岐(今 `stage.lab` を見ている所)は `isInventoryFree(stage) = stage.lab || stage.custom` に置き換える。custom の上限は `limits` のとおり(実験室の無制限ではない)、値は実験室の候補(コンデンサの nF を含む)。トレイに出す種類は `limits` が 1 以上の種類。
- **作る**(純粋。`src/stages/custom.ts`): `customStageFromLab(input): { stage: StageDef } | { error: string }`。input:
  - `settings: LabSettings`、`board: BoardState`(実験室の盤面)、`removed: string[]`(プレイヤーが置く部品の id)、`mode: 'blank' | 'fill'`、`title`、`goal`、`tolerance`(0.05 か 0.1)、`fromS`(省略可)、`sameTypeUnlimited: boolean`、`hints: string[]`(0〜3)
  - 作る面: id は 0(使う側でふる)、`custom: true`、`durationS`・`dtS`・`board`・`ground` は `labStageFor(settings)` と同じ。測定点は実験室の残っている測定点(`markerOff` を除き、`markerMoves` の位置で)。
  - `fixedParts` = 外さない部品(id を `f1`〜 に付け替え、`fixed: true`)。
  - mode `fill`: すべての配線を `fixedWires`(`fw1`〜)にし、外した部品の位置と向きを `slots` に。`reference` = 外した部品(`p1`〜)だけ。
  - mode `blank`: 配線はすべて `reference.wires`(`w1`〜)、`fixedWires`・`slots` はなし。`reference.parts` = 外した部品。
  - `limits` = 外した部品の種類ごとの数(`sameTypeUnlimited` なら 99)。
  - `judge` = `{ type: 'waveform', tolerance, fromS }`。`circuitName` は題と同じ。
  - 検証して `error` を返す: 外す部品が 0 個(blank でも)・想定解でショートか警告・想定解が自分の判定に合格しない・**何も置かない盤(固定だけ)でも合格してしまう**(「部品を置かなくても目標と同じになります」)・題が空。
- **ファイル**(`src/game/stageFile.ts`): `{ format: 'circuit-puzzle/stage'; version: 1; stage }`。`toStageFile`・`stringifyStageFile`・`parseStageFile(text)`(形・custom の印・`validateStage`・想定解が合格すること)。共有の URL 用に `encodeStageShare`・`decodeStageShare`(T96 の deflate-raw と base64url を共通の関数にして使う)。
- **保存**: `SaveData.custom?: CustomEntry[]`(`{ key: string; stage: StageDef; addedAt: number; cleared?: true; best?: StageStars }`)。key は `stringifyStageFile` の文字列の FNV-1a(32 bit、16 進 8 桁)。`addCustomStage(save, stage, now)`(同じ key は増やさない)・`removeCustomStage(save, key)`・`recordCustomResult(save, key, stars)`。`parseSave` が読む(壊れた項目は捨てる)。version は 4 のまま。自作の問題では報酬・コインは付けない。
- **遊ぶときの id**: `customStageId(index) = 1000 + index`(読み込んだ順)。T110 が `setDynamicStage` で登録する。
- architecture.md の 6・7 を書き換え、10 の T108 を「実装済み」にする。

## テスト
- 見本の盤面(9 V → 10 kΩ → OUT1 → 20 kΩ → GND)で 20 kΩ を外して `blank`: fixedParts 2 個(電池・10 kΩ)・reference に 20 kΩ と配線すべて・limits `{ resistor: 1 }`。想定解が合格、空の盤は不合格。
- 同じ回路の `fill`: fixedWires が元の配線の数、slots 1 個、reference に部品だけ。
- 電池だけを外す・何も外さない・外しても目標が 0 V のまま(空でも合格)で error。
- ファイルの往復。壊れたファイルの理由。`addCustomStage` の重複。保存の往復。
- custom の面で、手持ち 0 の抵抗を置ける(上限 1 まで)・2 個目は上限で置けない。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] 実験室・ふつうの面の手持ちの扱いが変わらない(既存のテストが通る)
- [ ] `npm run check` が成功する

## 対象外
- 作る画面(T109)、一覧・遊ぶ・共有の画面(T110)

## 実装メモ
- 純粋: `stages/custom.ts`(`customStageFromLab`・`checkCustomStage`・`customStageId`)、`game/stageFile.ts`(ファイル・`encodeStageShare`/`decodeStageShare`・`customKeyOf`)、`game/customStages.ts`(保存)、共通の符号化 `game/shareCodec.ts`(labShare も使う)。テストは `stages/custom.test.ts`・`game/stageFile.test.ts`。
- custom の面は `validateStage` で id 0 を許す。ヒント 0 個なら `CUSTOM_DEFAULT_HINT`、goal が空なら既定の文。信号源の `slots` は custom だけ許す。想定解の合格には焼けなしも含める。
- 決定(管理者): 外す部品に電池・信号源以外が 1 個もなければ error「電池・信号源だけを外すことはできません」。電池・信号源を他の部品と一緒に外すのは許す(T110 で信号源の設定を custom に開く前提)。
- 後続へ: 信号源の「設定」・測定点の足す/消す・ms 表記は `stage.lab` のまま。自作の問題で信号源を置くと既定(正弦 5 V 1 Hz)で変えられないので、信号源を外す問題は T110 で「設定」を custom にも開く必要がある。ショップの戻る文言も custom では「面 1000 に戻る」になる。
