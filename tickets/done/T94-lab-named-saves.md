# T94: 実験室の回路に名前を付けて保存・開く

## 目的
実験室で組んだ回路を、名前を付けていくつも残し、あとで開けるようにする(授業の「今日の回路」「宿題の回路」など)。

## 読むもの
- `docs/architecture.md` の 7(`SaveData`・`LabSave`)・8.14・10「第 6 回の拡張」の「名前を付けて保存」
- `tickets/done/T91`〜`T93` の実装メモ
- `src/game/progress.ts`(`LabSave`・`saveLabBoard`・`saveLabSettings`)、`src/game/save.ts`(`parseLab`)、`src/ui/state.ts`(`gotoStage`・`replaceBoard`・履歴)、`src/ui/screens/play.ts`(実験室のヘッダー)、`src/ui/sheet.ts`・`src/ui/dialog.ts`

## 作るもの
- **保存の形**(純粋。progress.ts): `interface LabSlot { name: string; savedAt: number; settings: LabSettings; board: BoardState }`、`LabSave.slots?: LabSlot[]`(新しい順、最大 `LAB_SLOT_MAX = 30`)。関数:
  - `saveLabSlot(save, name, settings, board, now): SaveData`(同じ名前があれば上書き。名前は前後の空白を取り、1〜30 文字。空なら「名前なし 1」のように番号を振る)
  - `deleteLabSlot(save, name)`・`renameLabSlot(save, from, to)`(to が既にあれば失敗を返す)
  - `parseLab` が slots を読む(壊れた項目は捨てる。盤面は `parseBoard` 相当で検証)。version は 4 のまま。
- **画面**: 実験室のヘッダーに「📁 回路」(`data-action="lab-files"`)。シートに:
  - 今の回路の名前(開いた・保存した名前。なければ「名前なし」)と「保存」(今の名前で上書き)・「名前を付けて保存」(名前を入れる)・「新しい回路」(`labInitialBoard`。今の盤面を捨てる前に確認)。
  - 保存した回路の一覧(名前・日時・小さな盤の絵は不要、部品の数だけ)。押すと開く(今の盤面が保存と違えば確認)。各行に「名前を変える」「消す」(確認あり)。
  - 開くと、その設定(観測時間・盤の大きさ)も一緒に切り替える(`setDynamicStage`)。履歴は開いた盤面から始め直す。
- 今の名前は `LabSave.currentName?: string` に持つ(自動保存の盤面と一緒に残る)。
- architecture.md の 7・8.14 を書き換え、10 の T94 を「実装済み」にする。

## テスト
- `saveLabSlot` の上書き・新しい順・31 個目で一番古いものが落ちる・空の名前に番号。
- `renameLabSlot` の衝突は失敗。`deleteLabSlot`。
- `parseSave` の往復で slots と currentName が残る。壊れた slot(盤面の部品の type が不明)は捨てられる。

## 受け入れ基準
- [ ] プレビューの実験室で 2 つの回路を別の名前で保存し、切り替えて開ける。観測時間・盤の大きさも回路ごとに戻る
- [ ] 名前の変更・削除ができる
- [ ] ページを読み込み直しても一覧が残る
- [ ] `npm run check` が成功する

## 対象外
- ファイルへの書き出し・読み込み(T95)、URL(T96)

## 実装メモ
- 純粋ロジックは progress.ts ではなく `src/game/labSlots.ts`(progress.ts の行数のため)。型 `LabSlot`・`LabSave.slots/currentName` は progress.ts。`saveLabBoard`/`saveLabSettings` が slots・currentName を残すよう直した。
- `saveLabSlot` は今の名前も設定する。`labIsDirty` は盤面の JSON 比較(名前なしなら初めの盤面と比較。組みかけの無名の回路は「新しい回路」で確認が出る)。
- 開く・新しい回路は入り直しで履歴が初期化。UI は `labFilesSheet.ts`。play.ts は 400 行ちょうど。
- プレビューで 2 回路の保存・切り替え(観測時間・盤の大きさも戻る)・名前変更(衝突はエラー)・消す・再読み込み後の一覧を確認。

