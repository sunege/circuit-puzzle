# T96: URL で回路を共有する・授業モード

## 目的
先生が URL を配るだけで、生徒が同じ回路を実験室で開けるようにする。進行に関係なく実験室を授業で使えるように「授業モード」を足す。

## 読むもの
- `docs/architecture.md` の 7・8.1(骨格)・8.14・10「第 5 回の改善」の「デバッグ」・10「第 6 回の拡張」の「URL で共有」「授業モード」
- `tickets/done/T95-lab-file-export.md` の実装メモ
- `src/game/labFile.ts`、`src/game/progress.ts`(`canPlayLab`・`labUnlockedTypes`)、`src/game/save.ts`、`src/ui/app.ts`(起動)、`src/ui/state.ts`(`gotoStage`)、`src/ui/screens/dataSheet.ts`・`src/ui/screens/debugSection.ts`、`src/ui/screens/stageSelect.ts`(実験室のカード)

## 作るもの
- **URL の形**(`src/game/labShare.ts`)
  - `encodeLabShare(file: LabFile): Promise<string>` = JSON → `CompressionStream('deflate-raw')` → base64url(`+`→`-`、`/`→`_`、`=` なし)。`decodeLabShare(text): Promise<{ file } | { error }>`(逆、最後に `parseLabFile`)。
  - 共有の URL = 今のページの URL の `#lab=<encoded>`。
- **共有する**: 回路のシートに「URL をコピー」(`navigator.clipboard.writeText`。使えなければ選択できる文字の欄に出す)。2000 文字を超えたら「長いので、ファイルで配るほうが確実です」と添える。
- **開く**: 起動時(と `hashchange`)に `#lab=` があれば読み、成功なら実験室をその回路で開く(今の実験室の盤面は「(自動退避) 日時」で slots に退避。名前は file.name)。**実験室が開いていなくても開ける**(この 1 回は `canPlayLab` を見ない。トレイの種類は今の規則のまま)。読んだら `#lab=…` を URL から消す(`history.replaceState`)。失敗したら一覧の画面で理由をバナーに出す。
- **授業モード**: `SaveData.classroom?: true`(version は 4 のまま。`parseSave` が読む)。設定のシート(`dataSheet.ts`)の、デバッグの欄の外に「授業モード」の切り替え(説明「実験室をすぐ使えて、実験室ですべての部品を置けます。面の進み具合・コインは変わりません」)。オンのとき:
  - `canPlayLab` が true。
  - `labUnlockedTypes` がすべての置ける種類と電池・信号源(`debugUnlockAll` と同じ範囲)。
  - (T110 で)自作の問題がすぐ遊べる。
  - 面の解放・星・コイン・ショップは変えない。
- architecture.md の 7・8.14 を書き換え、10 の T96 を「実装済み」にする。

## テスト
- `encodeLabShare` → `decodeLabShare` の往復(Node 18+ の `CompressionStream` で動く。動かない環境ならテストを `describe.skipIf` にして実装メモに書く)。
- 壊れた文字列・別の format で error。
- 授業モードのセーブで `canPlayLab` が true、`labUnlockedTypes` が全種類。オフに戻すと元どおり。

## 受け入れ基準
- [ ] プレビューで回路の URL をコピーし、別のタブ(新しいセーブ = 実験室が開いていない状態)で開くと、その回路が実験室に出る
- [ ] 授業モードをオンにすると、新しいセーブでも一覧の実験室が開き、トレイにすべての部品が出る
- [ ] `npm run check` が成功する

## 対象外
- QR コード(依存を足さないため。URL を外の QR ツールに貼ってもらう)
- 自作の問題の URL(T110)

## 実装メモ
- 純粋: `src/game/labShare.ts`(往復のテストは Node の `CompressionStream` で動く)。読み込みは `src/ui/labShareLoader.ts`(`watchLabShare`、`app.ts` から起動)。実験室の盤面がなければ初めの盤面を退避する。
- 失敗の理由は `AppState.notice`(新設、`setNotice`)で一覧の赤い帯に出す。授業モードは `SaveData.classroom`、`setClassroom`、設定のシートのボタン。
- プレビューで `#lab=` から実験室が開く・壊れた URL の帯・授業モードで実験室のカードが開くことを確認。URL コピーのボタンはクリップボードの許可の都合で未操作(組み立ては単体テスト)。play.ts は変更なし。
