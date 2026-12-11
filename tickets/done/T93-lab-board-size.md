# T93: 実験室の盤の大きさを変える

## 目的
授業で大きめの回路(2 段の増幅・論理回路)を組めるように、実験室の盤を 15×13・21×15・27×19 から選べるようにする。

## 読むもの
- `docs/architecture.md` の 5.1・5.2(盤面)・8.2(表示とズーム)・8.14・10「第 6 回の拡張」の「盤の大きさを変える」
- `tickets/done/T91-lab-settings-model.md`・`tickets/done/T92-lab-duration-ui.md` の実装メモ
- `src/stages/lab.ts`、`src/board/model.ts`(`validateBoard`)、`src/board/markers.ts`(`markerMoves`)、`src/ui/state.ts`(`pushBoard`)、T92 の設定のシート、`src/ui/board/viewport.ts`(回路に合わせる)

## 作るもの
- **ずらす関数**(純粋。`src/stages/labResize.ts`): `resizeLabBoard(board, from: LabSettings, to: LabSettings): { board: BoardState } | { error: string }`
  - dy = to.rows − from.rows。部品・配線の両端・`markerMoves` の y を dy ずらす(x はそのまま)。下端の GND レールにつながる物はレールにつながったまま。
  - ずらした後に 0 ≤ x < cols・0 ≤ y < rows に入らない物があれば `error`(「盤の外に出る部品が 3 個あります。左上に寄せてから小さくしてください」の趣旨。数を入れる)。部品の本体がレールの行に乗る場合も error。
  - 動かしていない OUT(`markerMoves` にない)は、`labStageFor` が新しい大きさで置き直すので触らない。ただし新しい位置が部品の本体と重なるなら error。
- **シート**: T92 の設定のシートに「盤の大きさ」のチップ(小 15×13・中 21×15・大 27×19)。押すと `resizeLabBoard` → 成功なら設定を保存し、新しい盤面を履歴に 1 件積み、表示を回路に合わせ直す。失敗なら理由をシートに出して変えない。元に戻すで盤面は戻るが、設定は戻らなくてよい(そのときは盤面がはみ出さないことを確かめてから戻す。戻せなければ「元に戻す」を無効にする、など簡単な扱いでよい。実装メモに書く)。
- architecture.md の 8.14 を書き換え、10 の T93 を「実装済み」にする。

## テスト
- 15×13 → 21×15 で、(3,10) の電池が (3,12) に、レール y = 12 の端は y = 14 に移り、`validateBoard` を通る。
- 21×15 → 15×13 で、x = 18 の部品があれば error(数が入る)。y = 1 の部品があれば error。
- 往復(小 → 大 → 小)で元の盤面に戻る。
- `markerMoves` の OUT1 も dy ずれる。

## 受け入れ基準
- [ ] プレビューの実験室で「大」にすると盤が広がり、組んだ回路が下端(GND)にそろったまま残る
- [ ] 回路がはみ出すときは小さくできず、理由が出る
- [ ] `npm run check` が成功する

## 対象外
- ふつうの面の盤の大きさ
- 任意の行数・列数の入力

## 実装メモ
- `src/stages/labResize.ts` の `resizeLabBoard`(テスト `labResize.test.ts`)と、`labSettingsSheet.ts` の `applyLabResize`。成功したら盤面・設定を保存して `gotoStage` で入り直す(T92 と同じ。履歴は初期化されるので「元に戻す」で古い大きさに戻ることはなく、はみ出しの心配もない)。
- 動かしていない OUT は x = cols − 3 に置き直されるため、その旧位置にあった配線の端はつながらなくなる(チケットどおり触っていない)。
- 「計算中…」は T93 のチケットに記述がないので作っていない。
