# T95: 回路ファイル(JSON)の書き出し・読み込みと、波形の CSV

## 目的
実験室の回路をファイルにして配ったり、提出させたりできるようにする。測った波形を CSV にして、表計算ソフトで調べられるようにする。

## 読むもの
- `docs/architecture.md` の 5.2(`BoardState`)・7・8.14・10「第 6 回の拡張」の「回路ファイル」
- `tickets/done/T94-lab-named-saves.md` の実装メモ
- `src/game/save.ts`(`parseSave` の検証の書き方・`exportSave`)、`src/board/model.ts`(`validateBoard`)、`src/stages/lab.ts`(`parseLabSettings`・`labStageFor`)、T94 の回路のシート、`src/ui/screens/dataSheet.ts`(セーブの書き出し・読み込みの UI。同じやり方で)、`src/ui/screens/measureController.ts`(最後の測定の結果)

## 作るもの
- **ファイルの形**(純粋。`src/game/labFile.ts`)
  - `interface LabFile { format: 'circuit-puzzle/lab'; version: 1; name: string; settings: LabSettings; board: BoardState }`
  - `toLabFile(name, settings, board): LabFile`、`stringifyLabFile(file): string`(2 文字の字下げ)
  - `parseLabFile(text): { file: LabFile } | { error: string }`: JSON でない・format が違う・version が 1 でない・settings が候補にない・部品の種類が実験室で置けない・座標が盤の外・値が候補にない、を日本語の理由で返す。`validateBoard(board, constraintsOf(labStageFor(settings)))` も通す。
- **書き出し・読み込み**: T94 の回路のシートに「ファイルに書き出す」(`<name>.circuit.json` を `Blob` と `a[download]` で保存)と「ファイルから読む」(`input[type=file]`、`.json`)。読んだら、今の盤面を「(自動退避) 日時」の名前で slots に退避してから開く。エラーはシートに出す。
- **波形の CSV**(純粋。`src/ui/waveCsv.ts`): `waveCsv(times, series: { label, unit, values }[]): string`。1 行目 `t [s],OUT1 [V],…`、以下全ステップ(1 万 1 行)。数値は有効数字 6 桁。実験室のグラフの近く(凡例の行か、再生の行)に「CSV」ボタン(最後の測定があるときだけ)。ファイル名 `<回路の名前>-wave.csv`。ふつうの面には出さない。
- architecture.md の 8.14 を書き換え、10 の T95 を「実装済み」にする。

## テスト
- `toLabFile` → `stringifyLabFile` → `parseLabFile` の往復で同じ。
- それぞれの壊れ方で理由が返る(JSON でない・format 違い・版違い・不明な部品・盤の外・候補にない値)。
- `waveCsv` の 1 行目と行数、`1e-9` のような小さい値の書式。

## 受け入れ基準
- [ ] プレビューの実験室で回路を書き出し、新しい回路にしてから読み込むと元に戻る
- [ ] 壊れたファイルを読むと理由が出て、今の盤面は変わらない
- [ ] 測ったあと CSV を保存でき、表計算ソフトで開ける形になっている
- [ ] `npm run check` が成功する

## 対象外
- URL での共有(T96)、自作の問題のファイル(T108)

## 実装メモ
- 純粋: `src/game/labFile.ts`(`parseLabFile` は部品の種類・固定部品を先に見て、`parseBoard`(save.ts から export)と `validateBoard` を通す)、`src/ui/waveCsv.ts`。保存は `ui/download.ts`。
- 読み込みは `importLabFile`: 退避(自動退避 日時)→ファイルの名前で保存・開く。名前が重なれば「 (2)」(`uniqueLabName`)。CSV ボタンは `labCsvButton.ts`、`MeasureController.last()` を追加。
- プレビューで CSV(10001 行+見出し)・壊れたファイルの理由表示・読み込み・書き出しを確認。play.ts は 399 行。
